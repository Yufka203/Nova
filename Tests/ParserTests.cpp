#include "Parser.hpp"
#include <cstdlib>
#include <iostream>

namespace {
void check(bool ok, std::string_view source) {
    if (!ok) {
        std::cerr << "Başarısız: " << source << '\n';
        std::exit(1);
    }
}

void valid(std::string_view source, std::string_view expected) {
    check(nova::format(nova::parse(nova::lex(source))) == expected, source);
}

void invalid(std::string_view source, std::string_view code, size_t line, size_t column) {
    try {
        nova::parse(nova::lex(source));
        check(false, source);
    } catch (const nova::ParseError& e) {
        check(e.code == code && e.at.line == line && e.at.column == column, source);
    }
}
}

int main() {
    valid("// boş", "");
    valid("if (!a || b && x + 1 >= 4) { x += 3; } else {}",
          "(if (|| (! a) (&& b (>= (+ x 1) 4))) (block (= x (+ x 3))) (block))\n");
    valid("on frame(float dt) { print(Vector3(1, 2, 3).z * dt); }",
          "(on frame dt (block (print (* (.z (Vector3 1 2 3)) dt))))\n");
    invalid("while(true) {", "N201", 1, 14);
    invalid("on frame(int dt) {}", "N201", 1, 10);
    invalid("if (x) print(x);", "N201", 1, 8);
    invalid("print(f(1,));", "N202", 1, 11);
    valid("int x = 7; x = x - 2; print(x);",
          "(declare int x 7)\n(= x (- x 2))\n(print x)\n");
    valid("float t=1.5; bool b=true; string s=\"A B\"; b=false;",
          "(declare float t 1.5)\n(declare bool b true)\n(declare string s \"A B\")\n(= b false)\n");
    valid("print(1+12/3*2%5-4);", "(print (- (+ 1 (% (* (/ 12 3) 2) 5)) 4))\n");
    valid("print(-+(2+3)*4);", "(print (* (- (+ (group (+ 2 3)))) 4))\n");
    auto program = nova::parse(nova::lex(" print(2 / 0);"));
    const auto& expr = program.at(0).children.at(0);
    check(expr.kind == nova::NodeKind::Binary && expr.token.begin.column == 10 &&
          expr.begin.column == 8 && expr.end.column == 13 &&
          program[0].begin.byte == 1 && program[0].end.byte == 14, "Konum");
    invalid("int x = 1", "N201", 1, 10);
    invalid("\nprint();", "N202", 2, 7);
    invalid("a=b=1;", "N201", 1, 4);
    invalid("int = 3;", "N201", 1, 5);
    invalid("print(2+);", "N202", 1, 9);
    invalid("print(1;", "N201", 1, 8);
    invalid("print(" + std::string(128, '-') + "1);", "N203", 1, 135);
}
