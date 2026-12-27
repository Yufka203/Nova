#include "Bytecode.hpp"
#include <charconv>
#include <cmath>

namespace nova {
std::string display(const Value& value) {
    if (auto s = std::get_if<std::string>(&value)) return *s;
    if (auto b = std::get_if<bool>(&value)) return *b ? "true" : "false";
    if (auto i = std::get_if<int32_t>(&value)) return std::to_string(*i);
    if (auto v = std::get_if<Vector3>(&value))
        return "Vector3(" + display(v->x) + ", " + display(v->y) + ", " + display(v->z) + ")";
    float f = std::get<float>(value);
    if (f == 0) return "0.0";
    char buf[64];
    auto end = std::to_chars(buf, buf + sizeof buf, f).ptr;
    std::string text(buf, end);
    if (text.find_first_of(".eE") == std::string::npos) text += ".0";
    return text;
}

namespace detail {
using K = Kind;
float number(const Value& v) {
    if (auto i = std::get_if<int32_t>(&v)) return static_cast<float>(*i);
    return std::get<float>(v);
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

Value literal(const Token& t) {
    const auto& s = t.lexeme;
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
    throw ScriptError(t.begin, "N305", "Sayı izin verilen aralığın dışında.");
}

Kind binaryType(K op, K left, K right, Position at) {
    const bool numbers = numeric(left) && numeric(right);
    const bool vectors = left == K::Vector3 && right == K::Vector3;
    switch (op) {
    case K::Equal: case K::NotEqual:
        if (numbers || left == right) return K::Bool;
        break;
    case K::Less: case K::LessEqual: case K::Greater: case K::GreaterEqual:
        if (numbers) return K::Bool;
        break;
    case K::Percent:
        if (left == K::Int && right == K::Int) return K::Int;
        break;
    default:
        if (numbers) return left == K::Int && right == K::Int ? K::Int : K::Float;
        if (op == K::Plus && left == K::String && right == K::String) return K::String;
        if ((op == K::Plus || op == K::Minus) && vectors) return K::Vector3;
        if ((op == K::Star || op == K::Slash) && left == K::Vector3 && numeric(right)) return K::Vector3;
        if (op == K::Star && numeric(left) && right == K::Vector3) return K::Vector3;
    }
    throw ScriptError(at, "N304", "İşleç bu tipleri desteklemiyor.");
}

Value checked(int64_t n, Position at) {
    if (n < INT32_MIN || n > INT32_MAX) throw ScriptError(at, "N402", "Tam sayı taşması.");
    return static_cast<int32_t>(n);
}

float finite(float v, Position at) {
    if (!std::isfinite(v)) throw ScriptError(at, "N402", "Ondalıklı sayı taşması.");
    return v;
}

Vector3 finite(Vector3 v, Position at) {
    return {finite(v.x, at), finite(v.y, at), finite(v.z, at)};
}

template<typename T>
bool compare(K op, T a, T b) {
    switch (op) {
    case K::Less: return a < b;
    case K::Greater: return a > b;
    case K::LessEqual: return a <= b;
    case K::GreaterEqual: return a >= b;
    default: throw std::logic_error("Invalid comparison");
    }
}

Value binary(K op, const Value& a, const Value& b, Position at, const Limits& limits) {
    if (op == K::Equal || op == K::NotEqual) {
        bool same = a.index() == b.index() ? a == b : number(a) == number(b);
        return op == K::Equal ? same : !same;
    }
    if (auto s = std::get_if<std::string>(&a)) {
        const auto& suffix = std::get<std::string>(b);
        if (s->size() + suffix.size() > limits.stringBytes)
            throw ScriptError(at, "N404", "Metin boyutu sınırı aşıldı.");
        return *s + suffix;
    }
    if ((op == K::Slash || op == K::Percent) && number(b) == 0)
        throw ScriptError(at, "N401", "Sıfıra bölme veya sıfırla kalan alma.");
    auto va = std::get_if<Vector3>(&a);
    auto vb = std::get_if<Vector3>(&b);
    if (va && vb) {
        if (op == K::Plus) return finite({va->x + vb->x, va->y + vb->y, va->z + vb->z}, at);
        return finite({va->x - vb->x, va->y - vb->y, va->z - vb->z}, at);
    }
    if (va || vb) {
        auto v = va ? *va : *vb;
        float scale = number(va ? b : a);
        if (op == K::Slash) return finite({v.x / scale, v.y / scale, v.z / scale}, at);
        return finite({v.x * scale, v.y * scale, v.z * scale}, at);
    }
    if (std::holds_alternative<int32_t>(a) && std::holds_alternative<int32_t>(b)) {
        int64_t x = std::get<int32_t>(a), y = std::get<int32_t>(b);
        switch (op) {
        case K::Plus: return checked(x + y, at);
        case K::Minus: return checked(x - y, at);
        case K::Star: return checked(x * y, at);
        case K::Slash: return checked(x / y, at);
        case K::Percent: return checked(x % y, at);
        default: return compare(op, x, y);
        }
    }
    float x = number(a), y = number(b);
    switch (op) {
    case K::Plus: return finite(x + y, at);
    case K::Minus: return finite(x - y, at);
    case K::Star: return finite(x * y, at);
    case K::Slash: return finite(x / y, at);
    default: return compare(op, x, y);
    }
}
} // namespace detail
} // namespace nova
