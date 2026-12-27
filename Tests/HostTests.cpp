#include "Nova.hpp"
#include <cmath>
#include <iostream>
#include <limits>
#include <stdexcept>

namespace {
void require(bool condition, const char* message) {
    if (!condition) throw std::runtime_error(message);
}

template<class Error, class Action>
void rejects(Action action) {
    try { action(); }
    catch (const Error&) { return; }
    throw std::runtime_error("Invalid host input accepted");
}

float z(const nova::Instance& instance) {
    return std::get<nova::Vector3>(instance.get("position")).z;
}
}

int main() try {
    using namespace nova;
    Script platform(R"(
        expose(0.0, 12.0) float speed = 3.0;
        Vector3 position = Vector3.Zero;
        on frame(float dt) {
            position += Vector3.Forward * speed * dt;
        }
    )");
    require(platform.hasFrame(), "Missing event");
    const auto& speed = platform.fields().at(0);
    require(speed.name == "speed" && speed.minimum == 0 &&
            speed.maximum == 12 && speed.initial == 3, "Field data");
    for (int fps : {30, 60, 120, 144}) {
        Instance slow(platform), fast(platform);
        fast.setField("speed", 6);
        for (int tick = 0; tick < 2 * fps; ++tick) {
            slow.frame(1.f / fps);
            fast.frame(1.f / fps);
        }
        std::cout << fps << " fps: " << z(slow) << ", " << z(fast) << '\n';
        require(std::abs(z(slow) - 6) < 0.0001f, "Slow position");
        require(std::abs(z(fast) - 12) < 0.0001f, "Fast position");
    }
    Instance instance(platform);
    Script physics(R"(
        expose(1,10) float scale = 1;
        float captured = 0;
        int ticks = 0;
        int frames = 0;
        on start() { captured += scale; }
        on fixed(float step) { ticks += 1; }
        on frame(float dt) { frames += 1; }
    )");
    for (int fps : {30, 60, 90, 120, 144, 240}) {
        Instance actor(physics);
        actor.setField("scale", 5);
        for (int i = 0; i < fps * 2; ++i) actor.advance(1.0 / fps, 1.0 / 60);
        actor.start();
        require(std::get<float>(actor.get("captured")) == 5, "Start once after field setup");
        require(std::get<int32_t>(actor.get("ticks")) == 120, "Fixed step timing");
        require(std::get<int32_t>(actor.get("frames")) == 2 * fps, "Frame count");
        rejects<ScriptError>([&] { actor.advance(20); });
        rejects<std::invalid_argument>([&] { actor.advance(1, 0); });
    }
    require(z(instance) == 0, "Initial state");
    rejects<std::out_of_range>([&] { instance.setField("speed", 13); });
    rejects<std::out_of_range>([&] { instance.setField("speed", NAN); });
    rejects<std::out_of_range>([&] { instance.setField("position", 1); });
    rejects<std::out_of_range>([&] { instance.get("missing"); });
    rejects<std::out_of_range>([&] { instance.setAxis("move", -2); });
    rejects<std::invalid_argument>([&] { instance.frame(-1); });
    rejects<std::invalid_argument>([&] { instance.frame(std::numeric_limits<float>::infinity()); });

    std::string output;
    Instance player(Script(R"(
        Vector3 position = Vector3.Zero;
        float walk(float x) { return x * 4; }
        on frame(float elapsed) {
            position.z += walk(axis("forward")) * elapsed;
            print(position.z);
        }
    )"), [&](auto text) { output += text; output += '\n'; });
    player.frame(1);
    player.setAxis("forward", 0.5f);
    player.frame(0.5f);
    player.setAxis("forward", -1);
    player.frame(0.25f);
    require(output == "0.0\n1.0\n0.0\n", "Host axis, temporary script lifetime and output");

    Limits limits;
    std::vector<std::string> events;
    Script input(R"(
        on frame(float dt) {
            if (pressed("jump")) { emit("jump", Vector3.Up); }
            if (released("jump")) { emit("up", true); }
        }
        on fixed(float dt) {
            if (pressed("jump")) { emit("impulse", 7); }
            if (button("jump")) { emit("held", 1); }
        }
    )");
    Instance character(input, {}, {}, [&](auto name, const Value& value) {
        events.push_back(std::string(name) + "=" + display(value));
    });
    character.setButton("jump", true);
    character.advance(1.0 / 120);
    character.setButton("jump", true);
    character.advance(3.0 / 120);
    character.setButton("jump", false);
    character.advance(1.0 / 60);
    require(events == std::vector<std::string>{
        "jump=Vector3(0.0, 1.0, 0.0)", "impulse=7", "held=1", "held=1", "up=true"
    }, "Independent frame and fixed input edges");
    limits.signals = 0;
    rejects<ScriptError>([&] { Instance x(Script("emit(\"start\", 1);"), {}, limits); });
    limits.instructions = 30;
    Instance limited(Script(R"(
        int calls = 0;
        on frame(float dt) {
            while (dt > 1) {}
            calls += 1;
        }
    )"), {}, limits);
    rejects<ScriptError>([&] { limited.frame(2); });
    limited.frame(0);
    require(std::get<int32_t>(limited.get("calls")) == 1, "Frame budget reset");
    limits.outputBytes = 3;
    rejects<ScriptError>([&] { Instance x(Script("print(123);"), {}, limits); });
    limits.stringBytes = 2;
    rejects<ScriptError>([&] { Instance x(Script("print(\"abc\");"), {}, limits); });
    return 0;
} catch (const std::exception& e) {
    std::cerr << e.what() << '\n';
    return 1;
}
