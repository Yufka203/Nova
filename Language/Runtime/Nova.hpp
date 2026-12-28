#pragma once

#include "Lexer.hpp"
#include <cstdint>
#include <functional>
#include <memory>
#include <map>
#include <random>
#include <utility>
#include <variant>

namespace nova {
struct Vector3 {
    float x = 0, y = 0, z = 0;
    bool operator==(const Vector3&) const = default;
};

using Value = std::variant<std::int32_t, float, bool, std::string, Vector3>;
std::string display(const Value& value);

struct ScriptError : std::runtime_error {
    Position at;
    std::string code;
    ScriptError(Position pos, std::string id, const char* message)
        : std::runtime_error(message), at(pos), code(std::move(id)) {}
};

struct Field {
    std::string name;
    float minimum, maximum, initial;
};

namespace detail { struct Code; struct Instruction; }

// A script owns immutable instructions. Instances can share a script.
class Script {
    std::shared_ptr<const detail::Code> code;
    friend class Instance;
public:
    explicit Script(std::string_view source);
    bool hasFrame() const;
    bool hasFixed() const;
    const std::vector<Field>& fields() const;
};

struct Limits {
    std::size_t signals = 256;
    std::size_t fixedSteps = 120;
    std::size_t callDepth = 64;
    std::size_t instructions = 100000;
    std::size_t outputBytes = 1024 * 1024;
    std::size_t stringBytes = 1024 * 1024;
};

// Views and references passed to callbacks are valid only during the call.
using Signal = std::function<void(std::string_view, const Value&)>;
using Output = std::function<void(std::string_view)>;

struct PhysicsState {
    Vector3 velocity{};
    bool isGrounded = false, collisionEnter = false, collisionStay = false, collisionExit = false, triggerEnter = false, triggerStay = false, triggerExit = false;
};

class Instance {
    PhysicsState physics;
    std::function<void(std::string_view, Vector3)> physicsCommand;

    std::shared_ptr<const detail::Code> code;
    struct Caller {
        const std::vector<detail::Instruction>* tape;
        std::size_t pc, base;
    };
    std::vector<Caller> callers;
    std::vector<Value> slots, stack, locals;
    Output output;
    Signal signal;
    struct Edge { bool pressed = false, released = false; };
    struct Button { bool held = false; Edge frame, fixed; };
    std::map<std::string, Button, std::less<>> buttons;
    Limits limits;
    std::map<std::string, float, std::less<>> axes;
    std::minstd_rand random{1};
    bool running = false;
    bool started = false;
    double accumulated = 0;
    enum class Event { Init, Start, Fixed, Frame };
    void execute(Event event);
public:
    explicit Instance(const Script& script, Output output = {}, Limits limits = {}, Signal signal = {});
    Instance(const Instance&) = delete;
    Instance& operator=(const Instance&) = delete;
    void onPhysicsCommand(std::function<void(std::string_view, Vector3)> handler) {
        physicsCommand = std::move(handler);
    }
    void setPhysics(const PhysicsState& state) { physics = state; }
    void start();
    void fixed(float seconds);
    void frame(float seconds);
    // Run fixed ticks before a render frame. Do not mix with manual ticks.
    void advance(double seconds, double fixedSeconds = 1.0 / 60.0);
    Value get(std::string_view name) const;
    void setField(std::string_view name, float value);
    void setButton(std::string_view name, bool down);
    void setAxis(std::string_view name, float value);
};
} // namespace nova
