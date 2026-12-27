// Optional real-time host test. Run nova_soak 960 for 16 minutes at 64 Hz.
#include "Nova.hpp"
#include <array>
#include <charconv>
#include <chrono>
#include <iostream>
#include <memory>
#include <thread>

int main(int argc, char** argv) {
    int seconds = 1;
    const bool fast = argc == 3 && std::string_view(argv[2]) == "--fast";
    if (argc > 2 && !fast) return 2;
    if (argc >= 2) {
        const std::string_view arg(argv[1]);
        auto end = arg.data() + arg.size();
        auto result = std::from_chars(arg.data(), end, seconds);
        if (result.ec != std::errc{} || result.ptr != end || seconds < 1 || seconds > 86400)
            return 2;
    }
    nova::Script script(R"(
        expose(1, 64) float speed = 1;
        Vector3 position = Vector3.Zero;
        int ticks = 0;
        on frame(float dt) {
            ticks += 1;
            Vector3 direction = Vector3.Right * axis("walk");
            if (length(direction) > 0) {
                position += normalize(direction) * speed * dt;
            }
        }
    )");
    std::array<std::unique_ptr<nova::Instance>, 64> actors;
    int speed = 0;
    for (auto& actor : actors) {
        actor = std::make_unique<nova::Instance>(script);
        actor->setField("speed", float(++speed));
    }
    using Clock = std::chrono::steady_clock;
    const auto start = Clock::now();
    int offset = 0;
    for (int tick = 0; tick < seconds * 64; ++tick) {
        const int direction = tick % 192 < 64 ? 1 : tick % 192 < 128 ? -1 : 0;
        offset += direction;
        int index = 0;
        for (auto& actor : actors) {
            ++index;
            actor->setAxis("walk", float(direction));
            actor->frame(1.f / 64);
            const auto pos = std::get<nova::Vector3>(actor->get("position"));
            const auto ticks = std::get<int32_t>(actor->get("ticks"));
            if (pos != nova::Vector3{float(offset * index) / 64, 0, 0} || ticks != tick + 1) {
                std::cerr << "State mismatch: " << tick << " actor " << index << std::endl;
                return 1;
            }
        }
        if (!fast)
            std::this_thread::sleep_until(start + std::chrono::microseconds(15625LL * (tick + 1)));
        if ((tick + 1) % (64 * 60) == 0)
            std::cout << (tick + 1) / 64 << " seconds, " << (tick + 1) * 64 << " updates OK" << std::endl;
    }
    std::cout << "PASS: " << seconds * 4096 << " updates" << std::endl;
}
