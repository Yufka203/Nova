#include "Lexer.hpp"
#include <cstdlib>
#include <iostream>

using nova::lex;
using K = nova::Kind;

void check(bool ok, const char* test) {
    if (!ok) {
        std::cerr << "Başarısız: " << test << '\n';
        std::exit(1);
    }
}

void error(std::string_view text, std::string_view code, size_t line, size_t column) {
    try {
        lex(text);
        check(false, "Hata bekleniyordu");
    } catch (const nova::LexError& e) {
        check(e.code == code && e.at.line == line && e.at.column == column, e.what());
    }
}

int main() {
    const auto sample = lex("int x = 10 + 5; // toplam");
    const K kinds[]{K::Int, K::Identifier, K::Assign, K::IntLiteral, K::Plus,
                    K::IntLiteral, K::Semicolon, K::End};
    const size_t columns[]{1, 5, 7, 9, 12, 14, 15, 26};
    check(sample.size() == std::size(kinds), "Sözcük sayısı");
    for (size_t i = 0; i < sample.size(); ++i)
        check(sample[i].kind == kinds[i] && sample[i].begin.column == columns[i],
              "Tasarım belgesi kabul testi");

    std::string names;
    for (const auto& t : lex("float bool string true false print intensity Int _a1 -2.5*/%()"))
        names += std::string(nova::name(t.kind)) + " ";
    check(names == "FLOAT BOOL STRING TRUE FALSE PRINT IDENT IDENT IDENT MINUS "
                   "FLOAT_LITERAL STAR SLASH PERCENT LPAREN RPAREN EOF ", "Türler");
    check(lex("").size() == 1, "Boş dosya");
    const auto unicode = lex("\xef\xbb\xbf\"Ü🌍\"; // ç\r\n\tb");
    check(unicode[0].begin.byte == 3 && unicode[0].begin.column == 1 &&
          unicode[0].end.byte == 11 && unicode[1].begin.column == 5 &&
          unicode[2].begin.line == 2 && unicode[2].begin.column == 2, "UTF-8 ve CRLF");
    const std::string escapes = R"("// \" \\ \n \r \t")";
    check(lex(escapes).at(0).lexeme == escapes, "Kaçışlar");
    error("int @x", "N101", 1, 5);
    error("  /*", "N104", 1, 3);
    error("true | false", "N101", 1, 6);
    check(lex("/* **/ x /*\r\n */ >= y")[1].kind == K::GreaterEqual, "Blok yorumu");
    error("1.", "N101", 1, 2);
    error("//\xff", "N101", 1, 3);
    error("\"a\n", "N102", 1, 1);
    error("print(\"a", "N102", 1, 7);
    error("\n\"ş\\q\"", "N103", 2, 3);
}
