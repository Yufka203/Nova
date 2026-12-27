#include "Lexer.hpp"
#include "Parser.hpp"
#include <fstream>
#include <iostream>
#include <iterator>

int main(int argc, char** argv) {
    const bool ast = argc == 3 && std::string_view(argv[1]) == "--ast";
    if (!ast && argc != 2) {
        std::cerr << "Kullanım: nova-lex [--ast] dosya.nova\n";
        return 2;
    }
    const auto path = argv[argc - 1];
    std::ifstream input(path, std::ios::binary);
    if (!input) {
        std::cerr << path << " açılamadı.\n";
        return 2;
    }
    try {
        const std::string source(std::istreambuf_iterator<char>{input}, {});
        const auto tokens = nova::lex(source);
        if (ast) {
            std::cout << nova::format(nova::parse(tokens));
            return 0;
        }
        for (const auto& token : tokens) {
            std::cout << token.begin.line << ':' << token.begin.column << '\t'
                      << nova::name(token.kind) << '\t' << token.lexeme << '\n';
        }
    } catch (const nova::LexError& error) {
        std::cerr << path << ':' << error.at.line << ':' << error.at.column
                  << " [" << error.code << "] " << error.what() << '\n';
        return 1;
    } catch (const nova::ParseError& error) {
        std::cerr << path << ':' << error.at.line << ':' << error.at.column
                  << " [" << error.code << "] " << error.what() << '\n';
        return 1;
    } catch (const std::ios_base::failure&) {
        std::cerr << path << " okunamadı.\n";
        return 2;
    }
}
