#include "Bytecode.hpp"
#include <algorithm>
#include <cmath>
#include <numbers>

namespace nova::detail {
using F = Function;
using K = Kind;

constexpr Signature builtins[] = {
    {"Vector3", F::Vector, 3}, {"abs", F::Abs, 1}, {"min", F::Min, 2},
    {"max", F::Max, 2}, {"clamp", F::Clamp, 3}, {"lerp", F::Lerp, 3},
    {"sin", F::Sin, 1}, {"cos", F::Cos, 1}, {"sqrt", F::Sqrt, 1},
    {"floor", F::Floor, 1}, {"ceil", F::Ceil, 1}, {"round", F::Round, 1},
    {"length", F::Length, 1}, {"distance", F::Distance, 2},
    {"normalize", F::Normalize, 1}, {"dot", F::Dot, 2}, {"cross", F::Cross, 2},
    {"moveTowards", F::MoveTowards, 3}, {"toString", F::ToString, 1}, {"axis", F::Axis, 1},
    {"button", F::Button, 1}, {"pressed", F::Pressed, 1},
    {"released", F::Released, 1}, {"emit", F::Emit, 2},
    {"radians", F::Radians, 1}, {"degrees", F::Degrees, 1}, {"atan2", F::Atan2, 2},
    {"rotateY", F::RotateY, 2}, {"smoothstep", F::SmoothStep, 3}, {"reflect", F::Reflect, 2},
    {"randomInt", F::RandomInt, 2}, {"random", F::Random, 0}, {"seed", F::Seed, 1},
    {"addForce", F::AddForce, 1},
    {"addImpulse", F::AddImpulse, 1},
    {"setVelocity", F::SetVelocity, 1},
    {"bodyVelocity", F::BodyVelocity, 0},
    {"isGrounded", F::IsGrounded, 0},
    {"collisionEnter", F::CollisionEnter, 0},
    {"collisionStay", F::CollisionStay, 0},
    {"collisionExit", F::CollisionExit, 0},
    {"triggerEnter", F::TriggerEnter, 0},
    {"triggerStay", F::TriggerStay, 0},
    {"triggerExit", F::TriggerExit, 0}
};
static_assert([] {
    for (std::size_t i = 0; i < std::size(builtins); ++i)
        if (static_cast<std::size_t>(builtins[i].id) != i) return false;
    return true;
}());

const Signature& signature(F id) { return builtins[static_cast<std::size_t>(id)]; }

const Signature& resolve(const Token& token) {
    for (const auto& fn : builtins)
        if (fn.name == token.lexeme) return fn;
    throw ScriptError(token.begin, "N307", "Bilinmeyen fonksiyon.");
}

K resultType(F id, std::span<const K> args, Position at) {
    bool numbers = std::all_of(args.begin(), args.end(), numeric);
    bool integers = std::all_of(args.begin(), args.end(), [](K k){ return k == K::Int; });
    bool vectors = std::all_of(args.begin(), args.end(), [](K k){ return k == K::Vector3; });
    switch (id) {
    case F::RandomInt: if (integers) return K::Int; break;
    case F::AddForce: case F::AddImpulse: case F::SetVelocity: if (vectors) return K::Void; break;
    case F::BodyVelocity: return K::Vector3;
    case F::IsGrounded: case F::CollisionEnter: case F::CollisionStay: case F::CollisionExit: case F::TriggerEnter: case F::TriggerStay: case F::TriggerExit: return K::Bool;
    case F::Seed: if (integers) return K::Void; break;
    case F::Random: return K::Float;
    case F::RotateY: if (args[0] == K::Vector3 && numeric(args[1])) return K::Vector3; break;
    case F::ToString: return K::String;
    case F::Button: case F::Pressed: case F::Released:
        if (args[0] == K::String) return K::Bool;
        break;
    case F::Emit: if (args[0] == K::String) return K::Void; break;
    case F::Axis: if (args[0] == K::String) return K::Float; break;
    case F::Vector: if (numbers) return K::Vector3; break;
    case F::Abs: case F::Min: case F::Max: case F::Clamp:
        if (numbers) return integers ? K::Int : K::Float;
        break;
    case F::Lerp: case F::MoveTowards:
        if (numbers) return K::Float;
        if (args[0] == K::Vector3 && args[1] == K::Vector3 && numeric(args[2])) return K::Vector3;
        break;
    case F::Length: case F::Distance: case F::Dot:
        if (vectors) return K::Float;
        break;
    case F::Normalize: case F::Cross: case F::Reflect:
        if (vectors) return K::Vector3;
        break;
    default: if (numbers) return K::Float;
    }
    throw ScriptError(at, "N307", "Fonksiyonun parametre tipleri uyumsuz.");
}

namespace {
double distance(Vector3 a, Vector3 b = {}) {
    return std::hypot(double(a.x)-b.x, double(a.y)-b.y, double(a.z)-b.z);
}

template<typename T>
T bounded(T x, T low, T high, Position at) {
    if (low > high) throw ScriptError(at, "N405", "Alt sınır üst sınırı aşamaz.");
    return std::clamp(x, low, high);
}
}

Value invoke(F id, std::span<const Value> args, Position at) {
    auto f = [&](int i) { return number(args[i]); };
    auto vec = [&](int i) { return std::get<Vector3>(args[i]); };
    if (id == F::ToString) return display(args[0]);
    if (id == F::Vector) return Vector3{f(0), f(1), f(2)};
    if (id == F::MoveTowards && f(2) < 0)
        throw ScriptError(at, "N405", "Adım uzunluğu negatif olamaz.");
    if (std::holds_alternative<Vector3>(args[0])) {
        Vector3 a = vec(0);
        if (id == F::Length) return finite(float(distance(a)), at);
        if (id == F::Normalize) {
            auto size = distance(a);
            if (size == 0) return Vector3{};
            return Vector3{float(a.x/size), float(a.y/size), float(a.z/size)};
        }
        if (id == F::RotateY) {
            const auto s = std::sin(f(1)), c = std::cos(f(1));
            return finite({a.x*c + a.z*s, a.y, a.z*c - a.x*s}, at);
        }
        Vector3 b = vec(1);
        if (id == F::Reflect) {
            double norm = distance(b);
            if (norm == 0) throw ScriptError(at, "N405", "Yüzey normali sıfır olamaz.");
            double k = 2 * (double(a.x)*b.x + double(a.y)*b.y + double(a.z)*b.z) / (norm * norm);
            return finite({float(a.x - k*b.x), float(a.y - k*b.y), float(a.z - k*b.z)}, at);
        }
        if (id == F::Distance) return finite(float(distance(a, b)), at);
        if (id == F::Dot) return finite(a.x*b.x + a.y*b.y + a.z*b.z, at);
        if (id == F::Cross)
            return finite({a.y*b.z-a.z*b.y, a.z*b.x-a.x*b.z, a.x*b.y-a.y*b.x}, at);
        float t = f(2);
        if (id == F::MoveTowards) {
            auto size = distance(a, b);
            if (size <= t) return b;
            t = float(t / size);
        }
        return finite({std::lerp(a.x,b.x,t), std::lerp(a.y,b.y,t), std::lerp(a.z,b.z,t)}, at);
    }
    if (std::all_of(args.begin(), args.end(), [](auto& v){return std::holds_alternative<int32_t>(v);})) {
        auto i = [&](int idx) { return std::get<int32_t>(args[idx]); };
        if (id == F::Abs) return checked(std::abs(int64_t(i(0))), at);
        if (id == F::Min) return std::min(i(0), i(1));
        if (id == F::Max) return std::max(i(0), i(1));
        if (id == F::Clamp) return bounded(i(0), i(1), i(2), at);
    }
    float x = f(0);
    switch (id) {
    case F::Abs: return std::abs(x);
    case F::Min: return std::min(x, f(1));
    case F::Max: return std::max(x, f(1));
    case F::Clamp: return bounded(x, f(1), f(2), at);
    case F::Lerp: return finite(std::lerp(x, f(1), f(2)), at);
    case F::MoveTowards: {
        double delta = double(f(1)) - x;
        if (std::abs(delta) <= f(2)) return f(1);
        return finite(x + std::copysign(f(2), float(delta)), at);
    }
    case F::Radians: return x * (std::numbers::pi_v<float> / 180.f);
    case F::Degrees: return finite(x * (180.f / std::numbers::pi_v<float>), at);
    case F::Atan2: return std::atan2(x, f(1));
    case F::SmoothStep: {
        if (x >= f(1)) throw ScriptError(at, "N405", "smoothstep için artan sınırlar gereklidir.");
        double t = std::clamp((double(f(2)) - x) / (double(f(1)) - x), 0.0, 1.0);
        return float(t*t*(3-2*t));
    }
    case F::Sin: return std::sin(x);
    case F::Cos: return std::cos(x);
    case F::Sqrt:
        if (x < 0) throw ScriptError(at, "N405", "Negatif sayının karekökü alınamaz.");
        return std::sqrt(x);
    case F::Floor: return std::floor(x);
    case F::Ceil: return std::ceil(x);
    case F::Round: return std::round(x);
    default: throw std::logic_error("Unknown builtin");
    }
}
} // namespace nova::detail
