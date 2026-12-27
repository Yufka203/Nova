#include "Parser.hpp"
#include <charconv>
#include <cmath>
#include <cstdint>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <iterator>
#include <limits>
#include <map>
#include <variant>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif

namespace {
using namespace nova;
using K = Kind;
using N = NodeKind;
using Value = std::variant<int32_t, float, bool, std::string>;
struct Error {
    Position at;
    const char* code;
    const char* message;
};

Value checked(int64_t n, Position at) {
    if (n < INT32_MIN || n > INT32_MAX)
        throw Error{at, "N402", "Tam sayı taşması."};
    return static_cast<int32_t>(n);
}

std::string decode(const std::string& s) {
    std::string out;
    for (size_t i = 1; i + 1 < s.size(); ++i) {
        char c = s[i];
        if (c == '\\') {
            c = s[++i];
            if (c == 'n') c = '\n';
            if (c == 'r') c = '\r';
            if (c == 't') c = '\t';
        }
        out += c;
    }
    return out;
}

std::string display(const Value& value) {
    if (auto s = std::get_if<std::string>(&value)) return *s;
    if (auto b = std::get_if<bool>(&value)) return *b ? "true" : "false";
    if (auto i = std::get_if<int32_t>(&value)) return std::to_string(*i);
    float f = std::get<float>(value);
    if (f == 0) return "0.0";
    char buf[64];
    auto end = std::to_chars(buf, buf + sizeof buf, f).ptr;
    std::string text(buf, end);
    if (text.find_first_of(".eE") == std::string::npos) text += ".0";
    return text;
}

float number(const Value& v) {
    if (auto i = std::get_if<int32_t>(&v)) return static_cast<float>(*i);
    return std::get<float>(v);
}

class Interpreter {
    // İlk geçişte yalnızca tipler ve sabitler denetlenir.
    bool checking;
    std::map<std::string, Value> variables;

    Value& lookup(const Token& t) {
        auto it = variables.find(t.lexeme);
        if (it == variables.end()) throw Error{t.begin, "N301", "Tanımsız değişken."};
        return it->second;
    }

    Value calculate(const Token& t, const Value& a, const Value& b) {
        K op = t.kind;
        if (op == K::Plus && a.index() == 3 && b.index() == 3) {
            if (checking) return std::string{};
            return std::get<std::string>(a) + std::get<std::string>(b);
        }
        bool integers = a.index() == 0 && b.index() == 0;
        if (a.index() > 1 || b.index() > 1 || (op == K::Percent && !integers))
            throw Error{t.begin, "N304", "İşleç bu tipleri desteklemiyor."};
        if (checking) return integers ? Value{0} : Value{0.f};
        if ((op == K::Slash || op == K::Percent) && number(b) == 0)
            throw Error{t.begin, "N401", "Sıfıra bölme veya sıfırla kalan alma."};
        if (integers) {
            int64_t x = std::get<int32_t>(a), y = std::get<int32_t>(b);
            switch (op) {
            case K::Plus: return checked(x + y, t.begin);
            case K::Minus: return checked(x - y, t.begin);
            case K::Star: return checked(x * y, t.begin);
            case K::Slash: return checked(x / y, t.begin);
            default: return checked(x % y, t.begin);
            }
        }
        float x = number(a), y = number(b);
        float result = op == K::Plus ? x+y : op == K::Minus ? x-y : op == K::Star ? x*y : x/y;
        if (!std::isfinite(result)) throw Error{t.begin, "N402", "Ondalıklı sayı taşması."};
        return result;
    }

    Value eval(const Node& n) {
        const Token& t = n.token;
        const auto& s = t.lexeme;
        if (n.kind == N::Name) return lookup(t);
        if (n.kind == N::Literal) {
            if (t.kind == K::StringLiteral) return decode(s);
            if (t.kind == K::True || t.kind == K::False) return t.kind == K::True;
            const char* end = s.data() + s.size();
            if (t.kind == K::IntLiteral) {
                int32_t i;
                if (std::from_chars(s.data(), end, i).ec == std::errc{}) return i;
            } else {
                float f;
                if (std::from_chars(s.data(), end, f).ec == std::errc{}) return f;
            }
            throw Error{t.begin, "N305", "Sayı izin verilen aralığın dışında."};
        }
        const auto& first = n.children.front();
        if (n.kind == N::Unary && t.kind == K::Minus && first.token.kind == K::IntLiteral) {
            std::string_view digits = first.token.lexeme;
            if (digits.substr(std::min(digits.find_first_not_of('0'), digits.size())) == "2147483648")
                return INT32_MIN;
        }
        Value left = eval(first);
        if (n.kind == N::Group) return left;
        if (n.kind == N::Unary) {
            if (left.index() > 1) throw Error{t.begin, "N304", "Sayı bekleniyordu."};
            if (t.kind == K::Plus) return left;
            return calculate(t, 0, left);
        }
        return calculate(t, left, eval(n.children.back()));
    }

public:
    explicit Interpreter(bool check) : checking(check) {}
    void run(const Program& program) {
        for (const auto& n : program) {
            const Node& expr = n.children.back();
            if (n.kind == N::Print) {
                auto value = eval(expr);
                if (!checking) std::cout << display(value) << '\n';
                continue;
            }
            bool declare = n.kind == N::Declaration;
            const auto& id = declare ? n.children.front().token : n.token;
            Value target;
            if (!declare) target = lookup(id);
            else {
                if (variables.contains(id.lexeme))
                    throw Error{id.begin, "N302", "Değişken zaten tanımlanmış."};
                if (n.token.kind == K::String) target = std::string{};
                if (n.token.kind == K::Bool) target = false;
                if (n.token.kind == K::Float) target = 0.f;
            }
            Value value = eval(expr);
            if (target.index() == 1 && value.index() == 0) value = number(value);
            if (target.index() != value.index())
                throw Error{expr.begin, "N303", "Değişken tipiyle uyumsuz değer."};
            variables.insert_or_assign(id.lexeme, std::move(value));
        }
    }
};
}

int main(int argc, char** argv) {
#ifdef _WIN32
    _setmode(_fileno(stdout), _O_BINARY);
    _setmode(_fileno(stdin), _O_BINARY);
#endif
    bool checkOnly = argc == 3 && std::string_view(argv[1]) == "--check";
    if (argc != 2 && !checkOnly) {
        std::cerr << "Kullanım: nova [--check] dosya.nova veya nova [--check] -\n";
        return 1;
    }
    std::ifstream file;
    const auto path = argv[argc - 1];
    bool buffer = std::string_view(path) == "-";
    if (!buffer) {
        file.open(path, std::ios::binary);
        if (!file) { std::cerr << "Dosya açılamadı.\n"; return 1; }
    }
    auto report = [&](Position pos, const auto& code, const char* message) {
        if (!buffer) std::cerr << path;
        std::cerr << ':' << pos.line << ':' << pos.column << " [" << code << "] " << message << '\n';
    };
    try {
        std::istream& input = buffer ? std::cin : file;
        std::string source(std::istreambuf_iterator<char>{input}, {});
        auto program = parse(lex(source));
        Interpreter(true).run(program);
        if (!checkOnly) Interpreter(false).run(program);
        return 0;
    } catch (const LexError& e) { report(e.at, e.code, e.what()); }
      catch (const ParseError& e) { report(e.at, e.code, e.what()); }
      catch (const Error& e) {
        report(e.at, e.code, e.message);
        return e.code[1] == '4' ? 2 : 1;
    }
    return 1;
}
