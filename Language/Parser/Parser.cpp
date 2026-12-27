#include "Parser.hpp"
#include <algorithm>
#include <utility>

namespace nova {
namespace {
using K = Kind;
using N = NodeKind;

int precedence(K kind) {
    switch (kind) {
    case K::Or: return 1;
    case K::And: return 2;
    case K::Equal: case K::NotEqual: return 3;
    case K::Less: case K::LessEqual: case K::Greater: case K::GreaterEqual: return 4;
    case K::Plus: case K::Minus: return 5;
    case K::Star: case K::Slash: case K::Percent: return 6;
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
        while (peek().kind == K::Dot) {
            take();
            const auto& member = expect(K::Identifier, "Alan adı bekleniyordu.");
            Node access{N::Member, member, left.begin, member.end, {}};
            access.height = left.height + 1;
            if (access.height > 128) throw ParseError("N203", member.begin, "İfade çok derin.");
            access.children.push_back(std::move(left));
            left = std::move(access);
        }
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
        case K::Plus: case K::Minus: case K::Not: {
            take();
            Node operand = expression(7, depth + 1);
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
        case K::Identifier: case K::Vector3: {
            take();
            if (peek().kind != K::LeftParen) return {N::Name, t, t.begin, t.end, {}};
            take();
            Node call{N::Call, t, t.begin, t.end, {}};
            if (peek().kind != K::RightParen) {
                for (;;) {
                    auto arg = expression(1, depth + 1);
                    call.height = std::max(call.height, arg.height + 1);
                    if (call.height > 128) throw ParseError("N203", t.begin, "İfade çok derin.");
                    call.children.push_back(std::move(arg));
                    if (peek().kind != K::Comma) break;
                    take();
                }
            }
            call.end = expect(K::RightParen, "')' bekleniyordu.").end;
            return call;
        }
        case K::IntLiteral: case K::FloatLiteral: case K::StringLiteral:
        case K::True: case K::False:
            return {N::Literal, take(), t.begin, t.end, {}};
        default:
            throw ParseError("N202", t.begin, "İfade bekleniyordu.");
        }
    }

    Node block(int depth) {
        const auto& open = expect(K::LeftBrace, "'{' bekleniyordu.");
        Node result{N::Block, open, open.begin, open.end, {}};
        while (peek().kind != K::RightBrace) {
            if (peek().kind == K::End) throw ParseError("N201", peek().begin, "'}' eksik.");
            result.children.push_back(statement(depth + 1));
        }
        result.end = take().end;
        return result;
    }

    static bool isType(K kind) {
        return kind == K::Int || kind == K::Float || kind == K::String ||
               kind == K::Bool || kind == K::Vector3;
    }

    Node function(const Token& type, int depth) {
        if (depth) throw ParseError("N201", type.begin, "Fonksiyon dosya düzeyinde tanımlanmalıdır.");
        Node result{N::Function, type, type.begin, type.end, {}};
        const auto& name = expect(K::Identifier, "Fonksiyon adı bekleniyordu.");
        result.children.push_back({N::Name, name, name.begin, name.end, {}});
        expect(K::LeftParen, "'(' bekleniyordu.");
        if (peek().kind != K::RightParen) {
            for (;;) {
                if (!isType(peek().kind)) throw ParseError("N201", peek().begin, "Parametre tipi bekleniyordu.");
                const auto& paramType = take();
                const auto& param = expect(K::Identifier, "Parametre adı bekleniyordu.");
                result.children.push_back({N::Parameter, paramType, paramType.begin, param.end,
                    {{N::Name, param, param.begin, param.end, {}}}});
                if (peek().kind != K::Comma) break;
                take();
            }
        }
        expect(K::RightParen, "')' bekleniyordu.");
        result.children.push_back(block(depth));
        result.end = result.children.back().end;
        return result;
    }

    Position endAssignment(bool update) {
        return update ? expect(K::RightParen, "')' bekleniyordu.").end
                      : expect(K::Semicolon, "';' bekleniyordu.").end;
    }

    Node assignment(const Token& start, bool update) {
        Node node{N::Assignment, start, start.begin, start.end, {}};
        if (peek().kind == K::Dot) {
            take();
            const auto& field = expect(K::Identifier, "Alan adı bekleniyordu.");
            node.kind = N::MemberAssignment;
            node.children.push_back({N::Name, field, field.begin, field.end, {}});
        }
        if (peek().kind == K::Assign) {
            take();
            node.children.push_back(expression());
            node.end = endAssignment(update);
            return node;
        }
        Token op = peek();
        bool increment = false;
        switch (op.kind) {
        case K::Plus: case K::Minus:
            if (tokens[index+1].kind != op.kind || tokens[index+1].begin.byte != op.end.byte)
                throw ParseError("N201", op.begin, "++ veya -- bekleniyordu.");
            increment = true;
            take();
            break;
        case K::AddAssign: op.kind = K::Plus; break;
        case K::SubAssign: op.kind = K::Minus; break;
        case K::MulAssign: op.kind = K::Star; break;
        case K::DivAssign: op.kind = K::Slash; break;
        case K::ModAssign: op.kind = K::Percent; break;
        default: throw ParseError("N201", op.begin, "Atama işleci bekleniyordu.");
        }
        take();
        op.lexeme.resize(1);
        Node rhs = increment
            ? Node{N::Literal, Token{K::IntLiteral, "1", op.begin, op.end}, op.begin, op.end, {}}
            : expression();
        Node binary{N::Binary, op, start.begin, rhs.end, {}};
        binary.height = rhs.height + 1;
        Node target{N::Name, start, start.begin, start.end, {}};
        if (node.kind == N::MemberAssignment) {
            const auto& field = node.children.front().token;
            target = {N::Member, field, start.begin, field.end, {target}, 2};
        }
        binary.children.push_back(std::move(target));
        binary.children.push_back(std::move(rhs));
        node.children.push_back(std::move(binary));
        node.end = endAssignment(update);
        return node;
    }

    Node statement(int depth = 0) {
        if (depth >= 64) throw ParseError("N203", peek().begin, "Blok çok derin.");
        if (peek().kind == K::LeftBrace) return block(depth);
        const auto& start = take();
        if (start.kind == K::Void ||
            (isType(start.kind) && peek().kind == K::Identifier && tokens[index+1].kind == K::LeftParen))
            return function(start, depth);
        Node node{N::Declaration, start, start.begin, start.end, {}};
        switch (start.kind) {
        case K::For: {
            node.kind = N::For;
            expect(K::LeftParen, "'(' bekleniyordu.");
            if (!isType(peek().kind) && peek().kind != K::Identifier)
                throw ParseError("N201", peek().begin, "Başlangıç bildirimi veya atama bekleniyordu.");
            auto init = statement(depth + 1);
            if (init.kind != N::Declaration && init.kind != N::Assignment)
                throw ParseError("N201", init.begin, "Başlangıç bildirimi veya atama bekleniyordu.");
            node.children.push_back(std::move(init));
            node.children.push_back(expression());
            expect(K::Semicolon, "';' bekleniyordu.");
            const auto& id = expect(K::Identifier, "Döngü adımı bekleniyordu.");
            node.children.push_back(assignment(id, true));
            node.children.push_back(block(depth));
            node.end = node.children.back().end;
            return node;
        }
        case K::If: case K::While: {
            node.kind = start.kind == K::If ? N::If : N::While;
            expect(K::LeftParen, "'(' bekleniyordu.");
            node.children.push_back(expression());
            expect(K::RightParen, "')' bekleniyordu.");
            node.children.push_back(block(depth));
            if (node.kind == N::If && peek().kind == K::Else) {
                take();
                node.children.push_back(peek().kind == K::If ? statement(depth + 1) : block(depth));
            }
            node.end = node.children.back().end;
            return node;
        }
        case K::Return:
            node.kind = N::Return;
            if (peek().kind != K::Semicolon) node.children.push_back(expression());
            node.end = expect(K::Semicolon, "';' bekleniyordu.").end;
            return node;
        case K::Break: case K::Continue:
            node.kind = start.kind == K::Break ? N::Break : N::Continue;
            node.end = expect(K::Semicolon, "';' bekleniyordu.").end;
            return node;
        case K::Const:
            node.kind = N::Constant;
            if (!isType(peek().kind))
                throw ParseError("N201", peek().begin, "Sabit için tip bekleniyordu.");
            node.token = take();
            [[fallthrough]];
        case K::Int: case K::Float: case K::Bool: case K::String: case K::Vector3: {
            const auto& id = expect(K::Identifier, "Değişken adı bekleniyordu.");
            node.children.push_back({N::Name, id, id.begin, id.end, {}});
            expect(K::Assign, "'=' bekleniyordu.");
            break;
        }
        case K::Identifier: {
            if (start.lexeme == "on" && peek().kind == K::Identifier) {
                const auto& event = take();
                if (depth) throw ParseError("N201", start.begin, "Olay dosya düzeyinde tanımlanmalıdır.");
                if (event.lexeme == "frame") node.kind = N::Frame;
                else if (event.lexeme == "fixed") node.kind = N::Fixed;
                else if (event.lexeme == "start") node.kind = N::Start;
                else throw ParseError("N201", event.begin, "start, fixed veya frame bekleniyordu.");
                expect(K::LeftParen, "'(' bekleniyordu.");
                if (node.kind == N::Start) {
                    expect(K::RightParen, "start parametre almaz.");
                    node.children.push_back(block(depth));
                    node.end = node.children.back().end;
                    return node;
                }
                expect(K::Float, "Kare süresi float olmalıdır.");
                const auto& param = expect(K::Identifier, "Kare süresi için ad bekleniyordu.");
                node.children.push_back({N::Name, param, param.begin, param.end, {}});
                expect(K::RightParen, "')' bekleniyordu.");
                node.children.push_back(block(depth));
                node.end = node.children.back().end;
                return node;
            }
            if (start.lexeme == "expose" && peek().kind == K::LeftParen) {
                if (depth) throw ParseError("N201", start.begin, "expose yalnızca dosya düzeyinde kullanılabilir.");
                node.kind = N::Expose;
                take();
                node.children.push_back(expression());
                expect(K::Comma, "',' bekleniyordu.");
                node.children.push_back(expression());
                expect(K::RightParen, "')' bekleniyordu.");
                if (peek().kind != K::Float) throw ParseError("N201", peek().begin, "expose için float bekleniyordu.");
                node.children.push_back(statement(depth + 1));
                node.end = node.children.back().end;
                return node;
            }
            if (peek().kind == K::LeftParen) {
                --index;
                node.kind = N::CallStatement;
                node.children.push_back(primary(0));
                node.end = expect(K::Semicolon, "';' bekleniyordu.").end;
                return node;
            }
            return assignment(start, false);
        }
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
    if (node.children.empty() && node.kind != N::Block && node.kind != N::Call) {
        out += node.token.lexeme;
        return;
    }
    out += '(';
    if (node.kind == N::Function) out += "fn ";
    if (node.kind == N::MemberAssignment) out += "set-member ";
    if (node.kind == N::Assignment) out += "= ";
    if (node.kind == N::Declaration) out += "declare ";
    if (node.kind == N::Constant) out += "const ";
    if (node.kind == N::Member) out += ".";
    if (node.kind == N::CallStatement) out += "call";
    else if (node.kind == N::Group) out += "group";
    else if (node.kind == N::Block) out += "block";
    else if (node.kind == N::Frame) out += "on frame";
    else if (node.kind == N::Fixed) out += "on fixed";
    else if (node.kind == N::Start) out += "on start";
    else out += node.token.lexeme;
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
