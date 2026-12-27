#pragma once
#include "Lexer.hpp"

namespace nova {
enum class NodeKind { Declaration, Assignment, Print, Binary, Unary, Group, Name, Literal,
                      Block, If, While, Break, Continue, Call, Member, Frame, Expose, Constant, Function, Parameter, Return, CallStatement, MemberAssignment, Start, Fixed, For };

struct Node {
    NodeKind kind;
    Token token; // İşleç, bildirim tipi, ad veya sabit
    Position begin, end;
    std::vector<Node> children;
    int height = 1;
};

using Program = std::vector<Node>;

struct ParseError : std::runtime_error {
    std::string code;
    Position at;
    ParseError(const char* id, Position pos, const char* message)
        : std::runtime_error(message), code(id), at(pos) {}
};

Program parse(const std::vector<Token>& tokens);
std::string format(const Program& program);
} // namespace nova
