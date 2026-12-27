"""Compare generated control-flow programs to an independent integer model."""
import random
import subprocess
import sys

runner = sys.argv[1]
count = int(sys.argv[2]) if len(sys.argv) > 2 else 40
rng = random.Random(9082)
for case in range(count):
    start = rng.randint(-1000, 1000)
    step = rng.randint(-35, 35)
    divisor = rng.randint(2, 9)
    repeats = rng.randint(1, 100)
    stop = rng.randint(1, repeats)
    boundary = rng.randint(-100, 100)
    score = start
    for i in range(1, repeats + 1):
        if i == stop:
            break
        if i % divisor == 0:
            continue
        score += step if score < boundary else -step
        score = max(-2000, min(2000, score))

    # Both loop forms must visit the same counters, including on continue.
    loop = (f"for (int i = 1; i <= {repeats}; i++) {{" if case % 2 else
            f"int i = 0; while (i < {repeats}) {{ i++;")
    source = f"""
        int update(int score, int step) {{
            if (score < {boundary}) {{ score += step; }}
            else {{ score -= step; }}
            return clamp(score, -2000, 2000);
        }}
        int score = {start};
        {loop}
            if (i == {stop}) {{ break; }}
            if (i % {divisor} == 0) {{ continue; }}
            score = update(score, {step});
        }}
        print(score);
    """
    result = subprocess.run([runner, "-"], input=source.encode(), capture_output=True, timeout=4)
    if result.returncode != 0 or result.stdout.strip() != str(score).encode() or result.stderr:
        raise AssertionError((case, source, result, score))
print(f"PASS: {count} generated programs")
