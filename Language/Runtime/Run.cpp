#include "Nova.hpp"
#include <charconv>
#include <cmath>
#include <fstream>
#include <iostream>
#include <iterator>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif

namespace {
template<typename T>
bool parseNumber(std::string_view text, T& result) {
    auto end = text.data() + text.size();
    auto parsed = std::from_chars(text.data(), end, result);
    return parsed.ec == std::errc{} && parsed.ptr == end;
}

int usage() {
    std::cerr << "Kullanım: nova [--check] [--frames sayı] [--dt saniye] [--fixed-fps hız] dosya.nova\n"
                 "      [--set alan=sayı] [--axis ad=sayı] [--button ad] [--watch alan] [--events] [--fields]\n"
                 "Standart girdiden okumak için dosya yerine - kullanın.\n";
    return 1;
}
}

int main(int argc, char** argv) {
#ifdef _WIN32
    _setmode(_fileno(stdout), _O_BINARY);
    _setmode(_fileno(stdin), _O_BINARY);
#endif
    if (argc < 2) return usage();
    bool checkOnly = false, showFields = false, events = false;
    std::vector<std::pair<std::string, float>> fields, axes;
    std::vector<std::string> buttons, watches;
    int frames = 1;
    double dt = 1.0 / 60.0, fixedFps = 60;
    for (int i = 1; i < argc - 1; ++i) {
        std::string_view arg = argv[i];
        if (arg == "--check") checkOnly = true;
        else if (arg == "--fields") showFields = true;
        else if (arg == "--events") events = true;
        else if ((arg == "--set" || arg == "--axis") && i + 1 < argc - 1) {
            std::string_view pair = argv[++i];
            auto sep = pair.find('=');
            float value = 0;
            if (sep == 0 || sep == pair.npos || !parseNumber(pair.substr(sep + 1), value) ||
                !std::isfinite(value)) return usage();
            (arg == "--set" ? fields : axes).emplace_back(pair.substr(0, sep), value);
        } else if ((arg == "--button" || arg == "--watch") && i + 1 < argc - 1) {
            (arg == "--button" ? buttons : watches).emplace_back(argv[++i]);
        } else if (arg == "--frames" && i + 1 < argc - 1) {
            if (!parseNumber(argv[++i], frames) || frames < 0) return usage();
        } else if (arg == "--dt" && i + 1 < argc - 1) {
            if (!parseNumber(argv[++i], dt) || dt < 0 || dt > 3600 || !std::isfinite(dt)) return usage();
        } else if (arg == "--fixed-fps" && i + 1 < argc - 1) {
            if (!parseNumber(argv[++i], fixedFps) || fixedFps < 1 || fixedFps > 1000 ||
                !std::isfinite(fixedFps)) return usage();
        } else return usage();
    }
    const char* path = argv[argc - 1];
    bool buffer = std::string_view(path) == "-";
    std::ifstream file;
    if (!buffer) {
        file.open(path, std::ios::binary);
        if (!file) { std::cerr << "Dosya açılamadı.\n"; return 1; }
    }
    try {
        std::istream& input = buffer ? std::cin : file;
        std::string source(std::istreambuf_iterator<char>{input}, {});
        nova::Script script(source);
        if (showFields) {
            for (const auto& f : script.fields())
                std::cout << f.name << '\t' << nova::display(f.minimum) << '\t' << nova::display(f.maximum)
                          << '\t' << nova::display(f.initial) << '\n';
            return 0;
        }
        if (checkOnly) return 0;
        nova::Signal sink;
        if (events) sink = [](auto name, const auto& value) {
            std::cout << "[event] " << name << " = " << nova::display(value) << '\n';
        };
        nova::Instance instance(script, [](std::string_view text) { std::cout << text << '\n'; }, {}, sink);
        for (const auto& [name, value] : fields) instance.setField(name, value);
        for (const auto& [name, value] : axes) instance.setAxis(name, value);
        for (const auto& name : buttons) instance.setButton(name, true);
        instance.start();
        if (script.hasFrame() || script.hasFixed())
            for (int i = 0; i < frames; ++i) instance.advance(dt, 1.0 / fixedFps);
        for (const auto& name : watches) {
            auto value = instance.get(name);
            std::cout << name << " = " << nova::display(value) << '\n';
        }
        return 0;
    } catch (const std::out_of_range& e) {
        std::cerr << e.what() << '\n';
        return 1;
    } catch (const nova::ScriptError& e) {
        if (!buffer) std::cerr << path;
        std::cerr << ':' << e.at.line << ':' << e.at.column << " [" << e.code << "] " << e.what() << '\n';
        return e.code.starts_with("N4") ? 2 : 1;
    } catch (const std::ios_base::failure&) {
        std::cerr << "Dosya okunamadı.\n";
        return 1;
    }
}
