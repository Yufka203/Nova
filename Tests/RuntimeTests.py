import subprocess
import sys

cases = [
    ("print(2+3*4); print((2+3)*4);", "14\n20\n", ""),
    ("int x=7; x=x-2; print(x);", "5\n", ""),
    ("print(-7/3); print(-7%3);", "-2\n-1\n", ""),
    ("float t=5/2; print(t); print(5/2.0);", "2.0\n2.5\n", ""),
    ('print("Üs" + " // 3D");', "Üs // 3D\n", ""),
    ("bool ready=true; print(ready);", "true\n", ""),
    ("print(-2147483648 % -1);", "0\n", ""),
    ("print(1); print(y);", "", "N301"),
    ("int x=1; int x=2;", "", "N302"),
    ("int x=1.5;", "", "N303"),
    ("print(true+1);", "", "N304"),
    ("print(2147483648);", "", "N305"),
    ("print(1); print(2/0); print(3);", "1\n", "N401"),
    ("print(1 / -0.0);", "", "N401"),
    ("print(-2147483648 / -1);", "", "N402"),
    ("print(2147483647+1);", "", "N402"),
]
for source, output, error in cases:
    result = subprocess.run([sys.argv[1], "-"], input=source.encode(), capture_output=True, timeout=5)
    status = 2 if error.startswith("N4") else int(bool(error))
    if result.stdout != output.encode() or result.returncode != status or (
        f"[{error}]".encode() not in result.stderr if error else bool(result.stderr)
    ):
        raise AssertionError((source, result))
print(f"{len(cases)} tests passed")

for source, error in [
    ("print(1); print(2/0);", ""),
    ("print(1); print(unknown);", "N301"),
    ("int x = true;", "N303"),
    ("print();", "N202"),
]:
    result = subprocess.run([sys.argv[1], "--check", "-"], input=source.encode(),
                            capture_output=True, timeout=5)
    if result.stdout or result.returncode != int(bool(error)) or (
        error and f"[{error}]".encode() not in result.stderr
    ):
        raise AssertionError((source, result))
