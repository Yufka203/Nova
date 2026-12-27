#include "Lexer.hpp"
#include <array>

namespace nova {
std::string_view name(Kind kind) {
    static constexpr std::array names{
        "INT", "FLOAT", "BOOL", "STRING", "TRUE", "FALSE", "PRINT", "IDENT",
        "INT_LITERAL", "FLOAT_LITERAL", "STRING_LITERAL", "PLUS", "MINUS", "STAR",
        "SLASH", "PERCENT", "ASSIGN", "LPAREN", "RPAREN", "SEMICOLON",
        "IF", "ELSE", "WHILE", "BREAK", "CONTINUE", "CONST", "VECTOR3",
        "LBRACE", "RBRACE", "COMMA", "DOT", "EQ", "NE", "NOT",
        "LT", "LE", "GT", "GE", "AND", "OR",
        "ADD_ASSIGN", "SUB_ASSIGN", "MUL_ASSIGN", "DIV_ASSIGN", "MOD_ASSIGN", "VOID", "RETURN", "FOR", "EOF"
    };
    static_assert(names.size() == static_cast<std::size_t>(Kind::End) + 1);
    return names.at(static_cast<std::size_t>(kind));
}

namespace {
bool digit(char c) { return c >= '0' && c <= '9'; }
bool letter(char c) {
    return c == '_' || (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z');
}

Kind wordKind(std::string_view word) {
    if (word == "int") return Kind::Int;
    if (word == "float") return Kind::Float;
    if (word == "bool") return Kind::Bool;
    if (word == "string") return Kind::String;
    if (word == "true") return Kind::True;
    if (word == "false") return Kind::False;
    if (word == "print") return Kind::Print;
    if (word == "return") return Kind::Return;
    if (word == "void") return Kind::Void;
    if (word == "if") return Kind::If;
    if (word == "else") return Kind::Else;
    if (word == "for") return Kind::For;
    if (word == "while") return Kind::While;
    if (word == "break") return Kind::Break;
    if (word == "continue") return Kind::Continue;
    if (word == "const") return Kind::Const;
    if (word == "Vector3") return Kind::Vector3;
    return Kind::Identifier;
}

class Scanner {
    std::string_view source;
    Position pos;

    bool done() const { return pos.byte == source.size(); }
    char peek(std::size_t ahead = 0) const {
        return ahead < source.size() - pos.byte ? source[pos.byte + ahead] : '\0';
    }

    // UTF-8 kod noktası başına bir sütun ilerle. CRLF tek satır sonudur.
    void advance() {
        const unsigned char c = peek();
        if (c == '\n' || (c == '\r' && peek(1) == '\n')) {
            pos.byte += c == '\r' ? 2 : 1;
            ++pos.line;
            pos.column = 1;
            return;
        }
        std::size_t width = 1;
        if (c >= 0x80) {
            const unsigned char next = peek(1);
            if (c < 0xc2 || c > 0xf4 || (c == 0xe0 && next < 0xa0) ||
                (c == 0xed && next >= 0xa0) || (c == 0xf0 && next < 0x90) ||
                (c == 0xf4 && next >= 0x90))
                throw LexError("N101", pos, "Geçersiz UTF-8.");
            width = c < 0xe0 ? 2 : c < 0xf0 ? 3 : 4;
            for (std::size_t i = 1; i < width; ++i)
                if ((peek(i) & 0xc0) != 0x80)
                    throw LexError("N101", pos, "Geçersiz UTF-8.");
        }
        pos.byte += width;
        ++pos.column;
    }

    void skipTrivia() {
        while (!done()) {
            if (peek() == '/' && peek(1) == '/') {
                while (!done() && peek() != '\n' && peek() != '\r') advance();
            } else if (peek() == '/' && peek(1) == '*') {
                Position start = pos;
                advance();
                advance();
                while (!done() && !(peek() == '*' && peek(1) == '/')) advance();
                if (done()) throw LexError("N104", start, "Blok yorumu kapatılmadı.");
                advance();
                advance();
            } else if (peek() == ' ' || peek() == '\t' || peek() == '\n' ||
                       (peek() == '\r' && peek(1) == '\n')) {
                advance();
            } else break;
        }
    }

    Kind stringLiteral(Position start) {
        while (!done() && peek() != '\n' && peek() != '\r') {
            if (peek() == '"') {
                advance();
                return Kind::StringLiteral;
            }
            if (peek() == '\\') {
                const Position escape = pos;
                advance();
                if (done() || peek() == '\n' || peek() == '\r') break;
                if (std::string_view{"\"\\nrt"}.find(peek()) == std::string_view::npos)
                    throw LexError("N103", escape, "Geçersiz kaçış dizisi.");
            }
            advance();
        }
        throw LexError("N102", start, "Dizge kapatılmadı.");
    }

    Kind scanOne() {
        const Position start = pos;
        const char c = peek();
        advance();
        if (letter(c)) {
            while (letter(peek()) || digit(peek())) advance();
            return wordKind(source.substr(start.byte, pos.byte - start.byte));
        }
        if (digit(c)) {
            while (digit(peek())) advance();
            if (peek() != '.' || !digit(peek(1))) return Kind::IntLiteral;
            advance();
            while (digit(peek())) advance();
            return Kind::FloatLiteral;
        }
        auto match = [&](char expected) {
            if (peek() != expected) return false;
            advance();
            return true;
        };
        switch (c) {
            case '{': return Kind::LeftBrace;
            case '}': return Kind::RightBrace;
            case ',': return Kind::Comma;
            case '.':
                if (!letter(peek())) throw LexError("N101", start, "Noktadan sonra alan adı bekleniyordu.");
                return Kind::Dot;
            case '!': return match('=') ? Kind::NotEqual : Kind::Not;
            case '<': return match('=') ? Kind::LessEqual : Kind::Less;
            case '>': return match('=') ? Kind::GreaterEqual : Kind::Greater;
            case '&':
                if (match('&')) return Kind::And;
                throw LexError("N101", start, "Mantıksal ve için && kullanın.");
            case '|':
                if (match('|')) return Kind::Or;
                throw LexError("N101", start, "Mantıksal veya için || kullanın.");
            case '"': return stringLiteral(start);
            case '+': return match('=') ? Kind::AddAssign : Kind::Plus;
            case '-': return match('=') ? Kind::SubAssign : Kind::Minus;
            case '*': return match('=') ? Kind::MulAssign : Kind::Star;
            case '/': return match('=') ? Kind::DivAssign : Kind::Slash;
            case '%': return match('=') ? Kind::ModAssign : Kind::Percent;
            case '=': return match('=') ? Kind::Equal : Kind::Assign;
            case '(': return Kind::LeftParen;
            case ')': return Kind::RightParen;
            case ';': return Kind::Semicolon;
            default: throw LexError("N101", start, "Tanınmayan karakter.");
        }
    }

public:
    explicit Scanner(std::string_view text) : source(text) {
        if (source.starts_with("\xef\xbb\xbf")) pos.byte = 3;
    }

    std::vector<Token> run() {
        std::vector<Token> tokens;
        for (;;) {
            skipTrivia();
            if (done()) {
                tokens.push_back({Kind::End, "", pos, pos});
                return tokens;
            }
            const Position start = pos;
            const Kind kind = scanOne();
            tokens.push_back({kind, std::string(source.substr(start.byte, pos.byte - start.byte)),
                              start, pos});
        }
    }
};
} // namespace

std::vector<Token> lex(std::string_view source) {
    return Scanner(source).run();
}
} // namespace nova
