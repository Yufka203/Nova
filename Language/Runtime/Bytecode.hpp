#pragma once

#include "Nova.hpp"
#include <map>
#include <optional>
#include <span>

namespace nova::detail {
enum class Op {
    Constant, Load, Store, ToFloat, Unary, Binary, Member, SetMember, Call,
    Print, Jump, JumpFalse, KeepTrue, KeepFalse, LocalLoad, LocalStore, Invoke, Return, Drop
};

struct Instruction {
    Op op;
    Position at;
    std::size_t argument;
};

struct Binding {
    std::size_t slot;
    Kind type;
    bool readOnly;
    bool local = false;
};

struct Routine {
    Kind result;
    std::vector<Kind> parameters;
    std::vector<Instruction> body;
    std::size_t slots = 0;
};

struct Code {
    std::vector<Routine> routines;
    std::vector<Instruction> init, start, fixed, frame;
    std::vector<Value> constants;
    std::vector<Field> fields;
    std::map<std::string, Binding, std::less<>> globals;
    std::optional<std::size_t> timeSlot, fixedSlot;
    std::size_t slots = 0;
};

enum class Function {
    Vector, Abs, Min, Max, Clamp, Lerp, Sin, Cos, Sqrt, Floor, Ceil, Round,
    Length, Distance, Normalize, Dot, Cross, MoveTowards, ToString, Axis, Button, Pressed, Released, Emit,
    Radians, Degrees, Atan2, RotateY, SmoothStep, Reflect, RandomInt, Random, Seed,
    AddForce, AddImpulse, SetVelocity, BodyVelocity, IsGrounded, CollisionEnter, CollisionStay, CollisionExit, TriggerEnter, TriggerStay, TriggerExit
};

struct Signature {
    std::string_view name;
    Function id;
    std::size_t arity;
};

const Signature& signature(Function id);
const Signature& resolve(const Token& token);
Kind resultType(Function id, std::span<const Kind> args, Position at);
Kind binaryType(Kind op, Kind left, Kind right, Position at);
Value binary(Kind op, const Value& a, const Value& b, Position at, const Limits& limits);
float number(const Value& v);
float finite(float v, Position at);
Vector3 finite(Vector3 v, Position at);
Value checked(std::int64_t n, Position at);
Value invoke(Function id, std::span<const Value> args, Position at);
Value literal(const Token& t);
inline bool numeric(Kind kind) { return kind == Kind::Int || kind == Kind::Float; }
} // namespace nova::detail
