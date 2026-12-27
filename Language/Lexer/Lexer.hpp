#pragma once

#include <cstddef>
#include <stdexcept>
#include <string>
#include <string_view>
#include <vector>

namespace nova {
enum class Kind {
    Int, Float, Bool, String, True, False, Print, Identifier,
    IntLiteral, FloatLiteral, StringLiteral, Plus, Minus, Star, Slash,
    Percent, Assign, LeftParen, RightParen, Semicolon,
    If, Else, While, Break, Continue, Const, Vector3,
    LeftBrace, RightBrace, Comma, Dot, Equal, NotEqual, Not,
    Less, LessEqual, Greater, GreaterEqual, And, Or,
    AddAssign, SubAssign, MulAssign, DivAssign, ModAssign, Void, Return, For, End
};

struct Position {
    std::size_t byte = 0;
    std::size_t line = 1;
    std::size_t column = 1;
};

struct Token {
    Kind kind;
    std::string lexeme; // Tırnaklar ve kaçışlar kaynakta yazıldığı gibi korunur.
    Position begin, end; // Bitiş konumu aralığa dahil değildir.
};

struct LexError : std::runtime_error {
    std::string code;
    Position at;

    LexError(const char* id, Position pos, const char* message)
        : std::runtime_error(message), code(id), at(pos) {}
};

std::string_view name(Kind kind);
std::vector<Token> lex(std::string_view source);
} // namespace nova
