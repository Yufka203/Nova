// Minimal headless host. No window or graphics library required.
#include "Nova.hpp"
#include <cmath>
#include <fstream>
#include <iostream>
#include <iterator>

int main(int argc, char** argv) try {
    if (argc != 2) {
        std::cerr << "nova_host Examples/Player.nova\n";
        return 1;
    }
    std::ifstream file(argv[1], std::ios::binary);
    if (!file) return 1;
    const std::string source{std::istreambuf_iterator<char>(file), {}};
    nova::Script script(source);
    int jumps = 0, landings = 0;
    nova::Instance player(script,
        [](auto text) { std::cout << text << '\n'; },
        {},
        [&](std::string_view name, const nova::Value& payload) {
            std::cout << name << " " << nova::display(payload) << '\n';
            if (name == "jump") ++jumps;
            if (name == "land") ++landings;
        });

    player.setField("speed", 4);
    player.setAxis("horizontal", 1);
    player.setAxis("vertical", 1);
    player.start();
    for (int frame = 0; frame < 240; ++frame) {
        player.setButton("jump", frame >= 4 && frame < 120);
        player.advance(1.0 / 120, 1.0 / 60);
    }
    auto pos = std::get<nova::Vector3>(player.get("position"));
    std::cout << "Final: " << nova::display(pos) << '\n';
    return jumps == 1 && landings == 1 && pos.y == 0 && pos.x == pos.z &&
           std::abs(std::hypot(pos.x, pos.z) - 8) < 0.001 ? 0 : 1;
} catch (const nova::ScriptError& e) {
    std::cerr << e.at.line << ':' << e.at.column << " [" << e.code << "] " << e.what() << '\n';
    return 1;
} catch (const std::exception& e) {
    std::cerr << e.what() << '\n';
    return 1;
}
