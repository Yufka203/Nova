// One process per play session. Only protocol records go to stdout.
#include "Nova.hpp"
#include <algorithm>
#include <array>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <sstream>

namespace {
std::string hex(std::string_view text) {
    constexpr char digits[] = "0123456789abcdef";
    std::string out;
    for (unsigned char c : text) {
        out += digits[c >> 4];
        out += digits[c & 15];
    }
    return out;
}

std::string decode(std::string_view s) {
    auto digit = [](char c) -> int {
        if (c >= '0' && c <= '9') return c - '0';
        if (c >= 'a' && c <= 'f') return c - 'a' + 10;
        throw std::invalid_argument("Geçersiz veri.");
    };
    if (s.size() % 2) throw std::invalid_argument("Eksik veri.");
    std::string out;
    for (std::size_t i = 0; i < s.size(); i += 2)
        out += char(digit(s[i]) * 16 + digit(s[i + 1]));
    return out;
}

struct Actor {
    int id;
    std::unique_ptr<nova::Instance> instance;
    std::array<bool, 3> bound{};
};
constexpr std::array names{"position", "rotation", "scale"};

void snapshot(const Actor& actor) {
    for (int i = 0; i < 3; ++i) {
        if (!actor.bound[i]) continue;
        auto v = std::get<nova::Vector3>(actor.instance->get(names[i]));
        std::cout << "v " << actor.id << ' ' << i << ' ' << v.x << ' ' << v.y << ' ' << v.z << '\n';
    }
}
}

int main() {
    std::ios::sync_with_stdio(false);
    std::cin.tie(nullptr);
    std::cout << std::setprecision(9);
    std::map<std::string, nova::Script> scripts;
    std::vector<Actor> actors;
    int id = -1;
    std::string line;
    int messages = 0;
    auto log = [&](std::string_view text) {
        if (++messages <= 40)
            std::cout << "l " << id << ' ' << hex(text.substr(0, 2048)) << '\n';
    };
    try {
        while (std::getline(std::cin, line)) {
            std::istringstream in(line);
            std::string cmd;
            in >> cmd;
            if (cmd == "add") {
                std::string source;
                if (!(in >> id >> source)) throw std::invalid_argument("Betik eksik.");
                auto [it, inserted] = scripts.try_emplace(source, decode(source));
                nova::Limits limits;
                limits.outputBytes = 65536;
                auto obj = std::make_unique<nova::Instance>(it->second, log, limits,
                    [&](std::string_view event, const nova::Value& value) {
                        log(std::string(event) + " → " + nova::display(value));
                    });
                obj->onPhysicsCommand([&](std::string_view command, nova::Vector3 v) {
                    std::cout << "p " << id << ' ' << command << ' ' << v.x << ' ' << v.y << ' ' << v.z << '\n';
                });
                std::string name;
                float value;
                while (in >> name) {
                    if (!(in >> value)) throw std::invalid_argument("Alan değeri eksik.");
                    obj->setField(name, value);
                }
                Actor actor{id, std::move(obj)};
                for (int i = 0; i < 3; ++i) {
                    try {
                        auto initial = actor.instance->get(names[i]);
                        if (!std::holds_alternative<nova::Vector3>(initial))
                            throw std::invalid_argument(std::string(names[i]) + " alanı Vector3 olmalıdır.");
                        actor.bound[i] = true;
                    } catch (const std::out_of_range&) { /* Optional channel. */ }
                }
                actors.push_back(std::move(actor));
                continue;
            }
            auto readPhysics = [&](Actor& actor) {
                nova::PhysicsState s;
                if (!(in >> s.velocity.x >> s.velocity.y >> s.velocity.z
                         >> s.isGrounded >> s.collisionEnter >> s.collisionStay >> s.collisionExit
                         >> s.triggerEnter >> s.triggerStay >> s.triggerExit))
                    throw std::invalid_argument("Fizik verisi eksik.");
                actor.instance->setPhysics(s);
            };
            if (cmd == "start") {
                for (auto& a : actors) {
                    id = a.id;
                    readPhysics(a);
                    a.instance->start();
                    snapshot(a);
                }
            } else if (cmd == "tick") {
                double dt;
                float x, z;
                int jump;
                if (!(in >> dt >> x >> z >> jump)) throw std::invalid_argument("Kare verisi eksik.");
                for (auto& a : actors) {
                    id = a.id;
                    readPhysics(a);
                    a.instance->setAxis("horizontal", x);
                    a.instance->setAxis("vertical", z);
                    a.instance->setButton("jump", jump != 0);
                    a.instance->advance(dt);
                    snapshot(a);
                }
            } else throw std::invalid_argument("Geçersiz komut.");
            messages = 0;
            std::cout << "ok\n" << std::flush;
        }
    } catch (const nova::ScriptError& e) {
        std::cout << "e " << id << ' ' << hex(std::to_string(e.at.line) + ":" +
            std::to_string(e.at.column) + " [" + e.code + "] " + e.what()) << '\n';
        return 1;
    } catch (const std::exception& e) {
        std::cout << "e " << id << ' ' << hex(e.what()) << '\n';
        return 1;
    }
}
