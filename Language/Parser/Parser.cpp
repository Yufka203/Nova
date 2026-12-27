#include "Parser.hpp"
#include <algorithm>
#include <utility>

namespace nova {
namespace {
using K = Kind;
using N = NodeKind;

int precedence(K kind) {
    switch (kind) {
    case K::Plus: case K::Minus: return 1;
    case K::Star: case K::Slash: case K::Percent: return 2;
    default: return 0;
    }
}

class Parser {
    const std::vector<Token>& tokens;
    std::size_t index = 0;
    const Token& peek() const { return tokens[index]; }
    const Token& take() { return tokens[index++]; }

    const Token& expect(K kind, const char* message) {
        if (peek().kind != kind)
            throw ParseError("N201", peek().begin, message);
        return take();
    }

    Node expression(int minimum = 1, int depth = 0) {
        if (depth >= 128)
            throw ParseError("N203", peek().begin, "İfade çok derin.");
        Node left = primary(depth);
        while (precedence(peek().kind) >= minimum) {
            const auto& op = take();
            Node right = expression(precedence(op.kind) + 1, depth + 1);
            Node binary{N::Binary, op, left.begin, right.end, {}};
            binary.height = 1 + std::max(left.height, right.height);
            if (binary.height > 128)
                throw ParseError("N203", op.begin, "İfade çok derin.");
            binary.children.push_back(std::move(left));
            binary.children.push_back(std::move(right));
            left = std::move(binary);
        }
        return left;
    }

    Node primary(int depth) {
        const auto& t = peek();
        switch (t.kind) {
        case K::Plus: case K::Minus: {
            take();
            Node operand = expression(3, depth + 1);
            Node unary{N::Unary, t, t.begin, operand.end, {}};
            unary.height = operand.height + 1;
            if (unary.height > 128)
                throw ParseError("N203", t.begin, "İfade çok derin.");
            unary.children.push_back(std::move(operand));
            return unary;
        }
        case K::LeftParen: {
            take();
            Node inner = expression(1, depth + 1);
            const auto& close = expect(K::RightParen, "')' bekleniyordu.");
            Node group{N::Group, t, t.begin, close.end, {}};
            group.height = inner.height + 1;
            if (group.height > 128)
                throw ParseError("N203", t.begin, "İfade çok derin.");
            group.children.push_back(std::move(inner));
            return group;
        }
        case K::Identifier:
            return {N::Name, take(), t.begin, t.end, {}};
        case K::IntLiteral: case K::FloatLiteral: case K::StringLiteral:
        case K::True: case K::False:
            return {N::Literal, take(), t.begin, t.end, {}};
        default:
            throw ParseError("N202", t.begin, "İfade bekleniyordu.");
        }
    }

    Node statement() {
        const auto& start = take();
        Node node{N::Declaration, start, start.begin, start.end, {}};
        switch (start.kind) {
        case K::Int: case K::Float: case K::Bool: case K::String: {
            const auto& id = expect(K::Identifier, "Değişken adı bekleniyordu.");
            node.children.push_back({N::Name, id, id.begin, id.end, {}});
            expect(K::Assign, "'=' bekleniyordu.");
            break;
        }
        case K::Identifier:
            node.kind = N::Assignment;
            expect(K::Assign, "'=' bekleniyordu.");
            break;
        case K::Print:
            node.kind = N::Print;
            expect(K::LeftParen, "'(' bekleniyordu.");
            break;
        default:
            throw ParseError("N201", start.begin, "Bildirim, atama veya print bekleniyordu.");
        }
        node.children.push_back(expression());
        node.height = node.children.back().height + 1;
        if (node.kind == N::Print)
            expect(K::RightParen, "')' bekleniyordu.");
        node.end = expect(K::Semicolon, "';' bekleniyordu.").end;
        return node;
    }

public:
    explicit Parser(const std::vector<Token>& input) : tokens(input) {}
    Program run() {
        if (tokens.empty() || tokens.back().kind != K::End)
            throw std::invalid_argument("EOF eksik.");
        Program result;
        while (peek().kind != K::End)
            result.push_back(statement());
        return result;
    }
};

void append(std::string& out, const Node& node) {
    if (node.children.empty()) {
        out += node.token.lexeme;
        return;
    }
    out += '(';
    if (node.kind == N::Assignment) out += "= ";
    if (node.kind == N::Declaration) out += "declare ";
    out += node.kind == N::Group ? "group" : node.token.lexeme;
    for (const auto& child : node.children) {
        out += ' ';
        append(out, child);
    }
    out += ')';
}
} // namespace

Program parse(const std::vector<Token>& tokens) {
    return Parser(tokens).run();
}

std::string format(const Program& program) {
    std::string out;
    for (const auto& statement : program) {
        append(out, statement);
        out += '\n';
    }
    return out;
}
} // namespace nova
