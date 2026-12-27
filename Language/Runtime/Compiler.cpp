#include "Bytecode.hpp"
#include "Parser.hpp"
#include <algorithm>
#include <limits>

namespace nova {
namespace {
using namespace detail;
using K = Kind;
using N = NodeKind;
using Scope = decltype(Code::globals);

struct Loop {
    std::size_t top;
    std::vector<std::size_t> exits;
};

class Compiler {
    Code& code;
    std::vector<Instruction>* tape;
    std::vector<Scope> scopes;
    std::vector<Loop> loops;
    std::map<std::string, std::size_t> functions;
    Routine* routine = nullptr;

    std::size_t emit(Op op, Position at, std::size_t argument = 0) {
        tape->push_back({op, at, argument});
        return tape->size() - 1;
    }
    void patch(std::size_t index) { tape->at(index).argument = tape->size(); }
    void push(Value value, Position at) {
        emit(Op::Constant, at, code.constants.size());
        code.constants.push_back(std::move(value));
    }
    Binding bind(const Token& name, K type, bool readOnly) {
        auto& scope = scopes.empty() ? code.globals : scopes.back();
        Binding binding{routine ? routine->slots++ : code.slots++, type, readOnly, routine != nullptr};
        if (!scope.emplace(name.lexeme, binding).second)
            throw ScriptError(name.begin, "N302", "Değişken bu blokta zaten tanımlanmış.");
        return binding;
    }
    Binding lookup(const Token& t) const {
        for (auto it = scopes.rbegin(); it != scopes.rend(); ++it) {
            auto found = it->find(t.lexeme);
            if (found != it->end()) return found->second;
        }
        auto found = code.globals.find(t.lexeme);
        if (found == code.globals.end())
            throw ScriptError(t.begin, "N301", "Tanımsız değişken.");
        return found->second;
    }
    static void requireBool(K type, Position at) {
        if (type != K::Bool) throw ScriptError(at, "N304", "bool türünde koşul bekleniyordu.");
    }

    static std::size_t memberIndex(K type, const Token& name) {
        if (type != K::Vector3 || name.lexeme.size() != 1 ||
            name.lexeme[0] < 'x' || name.lexeme[0] > 'z')
            throw ScriptError(name.begin, "N307", "Vector3 için x, y veya z bekleniyordu.");
        return static_cast<std::size_t>(name.lexeme[0] - 'x');
    }

    K expression(const Node& node) {
        const auto& t = node.token;
        const auto& children = node.children;
        switch (node.kind) {
        case N::Name: {
            if (t.kind == K::Vector3)
                throw ScriptError(t.begin, "N304", "Vector3 için bileşen veya yön bekleniyordu.");
            auto binding = lookup(t);
            emit(binding.local ? Op::LocalLoad : Op::Load, t.begin, binding.slot);
            return binding.type;
        }
        case N::Literal: {
            push(literal(t), t.begin);
            if (t.kind == K::IntLiteral) return K::Int;
            if (t.kind == K::FloatLiteral) return K::Float;
            if (t.kind == K::StringLiteral) return K::String;
            return K::Bool;
        }
        case N::Group: return expression(children[0]);
        case N::Member: {
            const auto& object = children[0];
            if (object.kind == N::Name && object.token.kind == K::Vector3) {
                Vector3 direction;
                if (t.lexeme == "Forward") direction.z = 1;
                else if (t.lexeme == "Up") direction.y = 1;
                else if (t.lexeme == "Right") direction.x = 1;
                else if (t.lexeme == "One") direction = {1,1,1};
                else if (t.lexeme != "Zero")
                    throw ScriptError(t.begin, "N307", "Bilinmeyen Vector3 sabiti.");
                push(direction, t.begin);
                return K::Vector3;
            }
            emit(Op::Member, t.begin, memberIndex(expression(object), t));
            return K::Float;
        }
        case N::Call: {
            auto it = functions.find(t.lexeme);
            if (it != functions.end()) {
                const auto& fn = code.routines[it->second];
                if (children.size() != fn.parameters.size())
                    throw ScriptError(t.begin, "N307", "Fonksiyonun parametre sayısı hatalı.");
                for (std::size_t i = 0; i < children.size(); ++i)
                    store(children[i], fn.parameters[i]);
                emit(Op::Invoke, t.begin, it->second);
                return fn.result;
            }
            auto& fn = resolve(t);
            if (children.size() != fn.arity)
                throw ScriptError(t.begin, "N307", "Fonksiyonun parametre sayısı hatalı.");
            std::vector<K> types;
            for (const auto& arg : children) types.push_back(expression(arg));
            if (std::find(types.begin(), types.end(), K::Void) != types.end())
                throw ScriptError(t.begin, "N307", "void parametre olarak kullanılamaz.");
            K result = resultType(fn.id, types, t.begin);
            emit(Op::Call, t.begin, static_cast<std::size_t>(fn.id));
            return result;
        }
        case N::Unary: {
            if (t.kind == K::Minus && children[0].token.kind == K::IntLiteral) {
                std::string_view digits = children[0].token.lexeme;
                auto first = digits.find_first_not_of('0');
                if (first != digits.npos && digits.substr(first) == "2147483648") {
                    push(INT32_MIN, t.begin);
                    return K::Int;
                }
            }
            K type = expression(children[0]);
            if (t.kind == K::Not) requireBool(type, t.begin);
            else if (!numeric(type) && type != K::Vector3)
                throw ScriptError(t.begin, "N304", "Sayı veya Vector3 bekleniyordu.");
            if (t.kind != K::Plus) emit(Op::Unary, t.begin, static_cast<std::size_t>(t.kind));
            return type;
        }
        case N::Binary: {
            K left = expression(children[0]);
            if (left == K::Void) throw ScriptError(t.begin, "N304", "void ile işlem yapılamaz.");
            if (t.kind == K::And || t.kind == K::Or) {
                requireBool(left, children[0].begin);
                auto jump = emit(t.kind == K::And ? Op::KeepFalse : Op::KeepTrue, t.begin);
                requireBool(expression(children[1]), children[1].begin);
                patch(jump);
                return K::Bool;
            }
            K right = expression(children[1]);
            K type = binaryType(t.kind, left, right, t.begin);
            emit(Op::Binary, t.begin, static_cast<std::size_t>(t.kind));
            return type;
        }
        default: throw std::logic_error("Expected expression");
        }
    }

    void store(const Node& expr, K target) {
        K type = expression(expr);
        if (target == K::Float && type == K::Int) emit(Op::ToFloat, expr.begin);
        else if (type != target)
            throw ScriptError(expr.begin, "N303", "Değişken tipiyle uyumsuz değer.");
    }

    static float fieldNumber(const Node& n) {
        if (n.kind == N::Unary && n.token.kind != K::Not) {
            float v = fieldNumber(n.children[0]);
            return n.token.kind == K::Minus ? -v : v;
        }
        if (n.kind != N::Literal || (n.token.kind != K::IntLiteral && n.token.kind != K::FloatLiteral))
            throw ScriptError(n.begin, "N308", "expose için sayı sabiti bekleniyordu.");
        return number(literal(n.token));
    }

    void statement(const Node& n) {
        const auto& c = n.children;
        switch (n.kind) {
        case N::Declaration: case N::Constant: {
            store(c[1], n.token.kind);
            auto binding = bind(c[0].token, n.token.kind, n.kind == N::Constant);
            emit(binding.local ? Op::LocalStore : Op::Store, n.begin, binding.slot);
            break;
        }
        case N::Expose: {
            Field field{c[2].children[0].token.lexeme, fieldNumber(c[0]), fieldNumber(c[1]),
                        fieldNumber(c[2].children[1])};
            if (field.minimum > field.maximum || field.initial < field.minimum || field.initial > field.maximum)
                throw ScriptError(n.begin, "N308", "expose aralığı veya başlangıç değeri geçersiz.");
            code.fields.push_back(std::move(field));
            statement(c[2]);
            break;
        }
        case N::Assignment: case N::MemberAssignment: {
            auto binding = lookup(n.token);
            if (binding.readOnly) throw ScriptError(n.begin, "N306", "Salt okunur değere atama yapılamaz.");
            if (n.kind == N::MemberAssignment) {
                auto index = memberIndex(binding.type, c[0].token);
                store(c[1], K::Float);
                emit(binding.local ? Op::LocalLoad : Op::Load, n.begin, binding.slot);
                emit(Op::SetMember, c[0].begin, index);
            } else store(c[0], binding.type);
            emit(binding.local ? Op::LocalStore : Op::Store, n.begin, binding.slot);
            break;
        }
        case N::CallStatement:
            if (expression(c[0]) != K::Void) emit(Op::Drop, n.begin);
            break;
        case N::Return:
            if (!routine) throw ScriptError(n.begin, "N311", "return yalnızca fonksiyon içinde kullanılabilir.");
            if ((routine->result == K::Void) != c.empty())
                throw ScriptError(n.begin, "N311", "Dönüş değeri fonksiyon imzasıyla uyumsuz.");
            if (!c.empty()) store(c[0], routine->result);
            emit(Op::Return, n.begin);
            break;
        case N::Print:
            if (expression(c[0]) == K::Void) throw ScriptError(n.begin, "N303", "void değeri yazdırılamaz.");
            emit(Op::Print, n.begin);
            break;
        case N::Block:
            scopes.emplace_back();
            for (auto& child : c) statement(child);
            scopes.pop_back();
            break;
        case N::If: {
            requireBool(expression(c[0]), c[0].begin);
            auto otherwise = emit(Op::JumpFalse, n.begin);
            statement(c[1]);
            if (c.size() == 3) {
                auto done = emit(Op::Jump, n.begin);
                patch(otherwise);
                statement(c[2]);
                patch(done);
            } else patch(otherwise);
            break;
        }
        case N::For: {
            scopes.emplace_back();
            statement(c[0]);
            const auto test = tape->size();
            requireBool(expression(c[1]), c[1].begin);
            const auto done = emit(Op::JumpFalse, n.begin);
            const auto body = emit(Op::Jump, n.begin);
            // Continue must run the update before testing the condition again.
            loops.push_back({tape->size(), {}});
            statement(c[2]);
            emit(Op::Jump, n.begin, test);
            patch(body);
            statement(c[3]);
            emit(Op::Jump, n.begin, loops.back().top);
            patch(done);
            for (auto jump : loops.back().exits) patch(jump);
            loops.pop_back();
            scopes.pop_back();
            break;
        }
        case N::While: {
            loops.push_back({tape->size(), {}});
            requireBool(expression(c[0]), c[0].begin);
            auto done = emit(Op::JumpFalse, n.begin);
            statement(c[1]);
            emit(Op::Jump, n.begin, loops.back().top);
            patch(done);
            for (auto jump : loops.back().exits) patch(jump);
            loops.pop_back();
            break;
        }
        case N::Break: case N::Continue:
            if (loops.empty()) throw ScriptError(n.begin, "N309", "Döngü dışında kullanılamaz.");
            if (n.kind == N::Break) loops.back().exits.push_back(emit(Op::Jump, n.begin));
            else emit(Op::Jump, n.begin, loops.back().top);
            break;
        default: throw std::logic_error("Expected statement");
        }
    }

    static bool returns(const Node& node) {
        if (node.kind == N::Return) return true;
        if (node.kind == N::Block)
            return std::any_of(node.children.begin(), node.children.end(), returns);
        return node.kind == N::If && node.children.size() == 3 &&
               returns(node.children[1]) && returns(node.children[2]);
    }

    void function(const Node& node) {
        const auto& name = node.children.front().token;
        if (!functions.emplace(name.lexeme, code.routines.size()).second)
            throw ScriptError(name.begin, "N302", "Fonksiyon zaten tanımlanmış.");
        routine = &code.routines.emplace_back(Routine{node.token.kind, {}, {}});
        tape = &routine->body;
        scopes.emplace_back();
        for (std::size_t i = 1; i + 1 < node.children.size(); ++i) {
            const auto& param = node.children[i];
            routine->parameters.push_back(param.token.kind);
            bind(param.children.front().token, param.token.kind, false);
        }
        const auto& body = node.children.back();
        for (auto& child : body.children) statement(child);
        if (routine->result == K::Void) emit(Op::Return, node.end);
        else if (!returns(body)) throw ScriptError(name.begin, "N311", "Her yol bir değer döndürmelidir.");
        scopes.pop_back();
        routine = nullptr;
        tape = &code.init;
    }

public:
    explicit Compiler(Code& target) : code(target), tape(&code.init) {}
    void compile(const Program& program) {
        std::map<N, const Node*> events;
        for (const auto& n : program) {
            if (n.kind == N::Function) function(n);
            else if (n.kind == N::Frame || n.kind == N::Fixed || n.kind == N::Start) {
                if (!events.emplace(n.kind, &n).second)
                    throw ScriptError(n.begin, "N310", "Olay zaten tanımlandı.");
            } else statement(n);
        }
        for (auto [kind, event] : events) {
            scopes.emplace_back();
            if (kind == N::Start) tape = &code.start;
            else {
                tape = kind == N::Frame ? &code.frame : &code.fixed;
                auto slot = bind(event->children[0].token, K::Float, true).slot;
                if (kind == N::Frame) code.timeSlot = slot;
                else code.fixedSlot = slot;
            }
            for (const auto& n : event->children.back().children) statement(n);
            scopes.pop_back();
        }
    }
};
} // namespace

Script::Script(std::string_view source) {
    auto compiled = std::make_shared<detail::Code>();
    try {
        Compiler(*compiled).compile(parse(lex(source)));
    } catch (const LexError& e) { throw ScriptError(e.at, e.code, e.what()); }
      catch (const ParseError& e) { throw ScriptError(e.at, e.code, e.what()); }
    code = std::move(compiled);
}

bool Script::hasFixed() const { return code->fixedSlot.has_value(); }
bool Script::hasFrame() const { return code->timeSlot.has_value(); }
const std::vector<Field>& Script::fields() const { return code->fields; }
} // namespace nova
