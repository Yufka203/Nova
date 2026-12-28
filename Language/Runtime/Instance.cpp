#include "Bytecode.hpp"
#include <algorithm>
#include <cmath>
#include <limits>

namespace nova {
using namespace detail;

Instance::Instance(const Script& script, Output sink, Limits budget, Signal listener)
    : code(script.code), slots(code->slots), output(std::move(sink)),
      signal(std::move(listener)), limits(budget) {
    stack.reserve(32);
    execute(Event::Init);
}

Value Instance::get(std::string_view name) const {
    auto it = code->globals.find(name);
    if (it == code->globals.end()) throw std::out_of_range("Bilinmeyen betik alanı");
    return slots[it->second.slot];
}

void Instance::setField(std::string_view name, float value) {
    if (running) throw std::logic_error("Alan çalışırken değiştirilemez.");
    for (const auto& field : code->fields) {
        if (field.name != name) continue;
        if (!std::isfinite(value) || value < field.minimum || value > field.maximum)
            throw std::out_of_range("Alan değeri aralık dışında.");
        slots[code->globals.at(field.name).slot] = value;
        return;
    }
    throw std::out_of_range("Alan expose ile açılmadı.");
}

void Instance::setAxis(std::string_view name, float value) {
    if (running) throw std::logic_error("Girdi çalışırken değiştirilemez.");
    if (!std::isfinite(value) || value < -1 || value > 1)
        throw std::out_of_range("Eksen değeri -1 ile 1 arasında olmalıdır.");
    axes.insert_or_assign(std::string(name), value);
}

void Instance::setButton(std::string_view name, bool down) {
    if (running) throw std::logic_error("Girdi çalışırken değiştirilemez.");
    auto& state = buttons[std::string(name)];
    if (state.held == down) return;
    state.held = down;
    if (down) state.frame.pressed = state.fixed.pressed = true;
    else state.frame.released = state.fixed.released = true;
}

void Instance::start() {
    if (running) throw std::logic_error("İç içe olay çağrısı.");
    if (started) return;
    if (!code->start.empty()) execute(Event::Start);
    started = true;
}

void Instance::fixed(float seconds) {
    if (!std::isfinite(seconds) || seconds <= 0)
        throw std::invalid_argument("Geçersiz fizik adımı.");
    start();
    if (!code->fixedSlot) return;
    slots[*code->fixedSlot] = seconds;
    execute(Event::Fixed);
    for (auto& entry : buttons) entry.second.fixed = {};
}

void Instance::advance(double seconds, double fixedSeconds) {
    if (!std::isfinite(seconds) || seconds < 0 || seconds > std::numeric_limits<float>::max() ||
        !std::isfinite(fixedSeconds) || fixedSeconds < std::numeric_limits<float>::min() ||
        fixedSeconds > std::numeric_limits<float>::max())
        throw std::invalid_argument("Geçersiz adım süresi.");
    start();
    if (code->fixedSlot) {
        const double next = accumulated + seconds;
        // Compare the quotient to avoid losing a tick at exact frame boundaries.
        const double count = std::floor(next / fixedSeconds + 1e-10);
        if (count > static_cast<double>(limits.fixedSteps))
            throw ScriptError({}, "N407", "Tek karede çok fazla fizik adımı istendi.");
        accumulated = std::max(0.0, next - count * fixedSeconds);
        for (std::size_t i = 0; i < static_cast<std::size_t>(count); ++i)
            fixed(static_cast<float>(fixedSeconds));
    }
    frame(static_cast<float>(seconds));
}

void Instance::frame(float seconds) {
    if (running) throw std::logic_error("İç içe kare çağrısı.");
    if (!std::isfinite(seconds) || seconds < 0)
        throw std::invalid_argument("Geçersiz kare süresi.");
    start();
    if (!code->timeSlot) return;
    slots[*code->timeSlot] = seconds;
    execute(Event::Frame);
    for (auto& entry : buttons) entry.second.frame = {};
}

void Instance::execute(Event event) {
    using K = Kind;
    struct Reset {
        bool& flag;
        ~Reset() { flag = false; }
    } reset{running};
    running = true;
    stack.clear();
    // Reuse capacity across frame calls, including after an interrupted script.
    callers.clear();
    locals.clear();
    std::size_t base = 0;
    const auto* tape = &code->init;
    if (event == Event::Frame) tape = &code->frame;
    if (event == Event::Fixed) tape = &code->fixed;
    if (event == Event::Start) tape = &code->start;
    std::size_t steps = limits.instructions;
    std::size_t remaining = limits.outputBytes;
    std::size_t signals = limits.signals;
    for (std::size_t pc = 0; pc < tape->size();) {
        auto [op, at, arg] = (*tape)[pc++];
        if (!steps--) throw ScriptError(at, "N403", "Komut sınırı aşıldı. Döngü koşulunu kontrol edin.");
        switch (op) {
        case Op::Invoke: {
            if (callers.size() >= limits.callDepth)
                throw ScriptError(at, "N406", "Fonksiyon çağrı sınırı aşıldı.");
            const auto& fn = code->routines[arg];
            callers.push_back({tape, pc, base});
            base = locals.size();
            locals.resize(base + fn.slots);
            for (auto i = fn.parameters.size(); i > 0; --i) {
                locals[base + i - 1] = std::move(stack.back());
                stack.pop_back();
            }
            pc = 0;
            tape = &fn.body;
            break;
        }
        case Op::Return: {
            locals.resize(base);
            auto caller = callers.back();
            callers.pop_back();
            tape = caller.tape;
            pc = caller.pc;
            base = caller.base;
            break;
        }
        case Op::LocalLoad:
            stack.push_back(locals[base + arg]);
            break;
        case Op::LocalStore:
            locals[base + arg] = std::move(stack.back());
            stack.pop_back();
            break;
        case Op::Drop:
            stack.pop_back();
            break;
        case Op::Constant:
            stack.push_back(code->constants[arg]);
            break;
        case Op::Load:
            stack.push_back(slots[arg]);
            break;
        case Op::Store:
            slots[arg] = std::move(stack.back());
            stack.pop_back();
            break;
        case Op::ToFloat:
            stack.back() = number(stack.back());
            break;
        case Op::Unary: {
            auto& value = stack.back();
            if (static_cast<K>(arg) == K::Not) value = !std::get<bool>(value);
            else value = binary(K::Star, value, -1, at, limits);
            break;
        }
        case Op::Binary: {
            auto right = std::move(stack.back());
            stack.pop_back();
            stack.back() = binary(static_cast<K>(arg), stack.back(), right, at, limits);
            break;
        }
        case Op::SetMember: {
            auto v = std::get<Vector3>(stack.back());
            stack.pop_back();
            auto value = std::get<float>(stack.back());
            if (arg == 0) v.x = value;
            else if (arg == 1) v.y = value;
            else v.z = value;
            stack.back() = v;
            break;
        }
        case Op::Member: {
            auto v = std::get<Vector3>(stack.back());
            stack.back() = arg == 0 ? v.x : arg == 1 ? v.y : v.z;
            break;
        }
        case Op::Call: {
            auto fn = static_cast<Function>(arg);
            auto args = std::span<const Value>(stack).last(signature(fn).arity);
            Value value;
            if (fn == Function::Seed) {
                random.seed(static_cast<std::uint32_t>(std::get<int32_t>(args[0])));
            } else if (fn == Function::Random) {
                value = std::generate_canonical<float, 24>(random);
            } else if (fn == Function::RandomInt) {
                int32_t low = std::get<int32_t>(args[0]), high = std::get<int32_t>(args[1]);
                if (low > high) throw ScriptError(at, "N405", "Rastgele sayı aralığı geçersiz.");
                value = std::uniform_int_distribution<int32_t>(low, high)(random);
            } else if (fn == Function::Axis) {
                auto axis = axes.find(std::get<std::string>(args[0]));
                value = axis == axes.end() ? 0.f : axis->second;
            } else if (fn == Function::Button || fn == Function::Pressed || fn == Function::Released) {
                const auto it = buttons.find(std::get<std::string>(args[0]));
                value = false;
                if (it != buttons.end()) {
                    const auto& state = it->second;
                    const auto& edge = event == Event::Fixed ? state.fixed : state.frame;
                    value = fn == Function::Button ? state.held :
                            fn == Function::Pressed ? edge.pressed : edge.released;
                }
            } else if (fn == Function::BodyVelocity) {
                value = physics.velocity;
            } else if (fn == Function::IsGrounded) {
                value = physics.isGrounded;
            } else if (fn == Function::CollisionEnter) {
                value = physics.collisionEnter;
            } else if (fn == Function::CollisionStay) {
                value = physics.collisionStay;
            } else if (fn == Function::CollisionExit) {
                value = physics.collisionExit;
            } else if (fn == Function::TriggerEnter) {
                value = physics.triggerEnter;
            } else if (fn == Function::TriggerStay) {
                value = physics.triggerStay;
            } else if (fn == Function::TriggerExit) {
                value = physics.triggerExit;
            } else if (fn == Function::AddForce || fn == Function::AddImpulse || fn == Function::SetVelocity) {
                if (!signals--) throw ScriptError(at, "N408", "Fizik komutu sınırı aşıldı.");
                if (physicsCommand) physicsCommand(signature(fn).name, std::get<Vector3>(args[0]));
            } else if (fn == Function::Emit) {
                if (!signals--) throw ScriptError(at, "N408", "Olay gönderme sınırı aşıldı.");
                if (signal) signal(std::get<std::string>(args[0]), args[1]);
            } else value = invoke(fn, args, at);
            stack.resize(stack.size() - args.size());
            if (fn != Function::Emit && fn != Function::Seed && fn != Function::AddForce &&
                fn != Function::AddImpulse && fn != Function::SetVelocity) stack.push_back(std::move(value));
            break;
        }
        case Op::Print: {
            auto text = display(stack.back());
            stack.pop_back();
            if (text.size() >= remaining) throw ScriptError(at, "N404", "Çıktı boyutu sınırı aşıldı.");
            remaining -= text.size() + 1;
            if (output) output(text);
            break;
        }
        case Op::Jump: pc = arg; break;
        case Op::JumpFalse:
            if (!std::get<bool>(stack.back())) pc = arg;
            stack.pop_back();
            break;
        case Op::KeepTrue: case Op::KeepFalse:
            if (std::get<bool>(stack.back()) == (op == Op::KeepTrue)) pc = arg;
            else stack.pop_back();
            break;
        }
        if (!stack.empty()) {
            const auto* str = std::get_if<std::string>(&stack.back());
            if (str && str->size() > limits.stringBytes)
                throw ScriptError(at, "N404", "Metin boyutu sınırı aşıldı.");
        }
    }
}
} // namespace nova
