"""Trim only the upstream WASM bindings; keep the actual C++ algorithms intact."""
from pathlib import Path
import re
import sys

root = Path(sys.argv[1])
cpp = root / "wasm/src/packingsolver_wasm.cpp"
cmake = root / "wasm/CMakeLists.txt"
s = cpp.read_text()
# Keep the original guillotine API and its Session implementation.
s = re.sub(r'^#include "packingsolver/(?!rectangleguillotine/)[^"]+"\n', '', s, flags=re.M)
s = re.sub(r'^    PACKINGSOLVER_WASM_RUN\((?!rectangleguillotine\))\w+\)\n', '', s, flags=re.M)
s = re.sub(r'^    PACKINGSOLVER_WASM_REOPTIMIZE\(\w+\)\n', '', s, flags=re.M)
assert '    PACKINGSOLVER_WASM_RUN(rectangleguillotine)' in s
assert '    PACKINGSOLVER_WASM_RUN(rectangle)' not in s
cpp.write_text(s)
s = cmake.read_text()
s, count = re.subn(
    r'target_link_libraries\(PackingSolver_wasm PRIVATE\s+PackingSolver_rectangleguillotine.*?\)',
    'target_link_libraries(PackingSolver_wasm PRIVATE\n    PackingSolver_rectangleguillotine)',
    s, count=1, flags=re.S)
assert count == 1
cmake.write_text(s)
print("Only the Rectangle Guillotine solver is exposed. Its internal library dependencies remain unchanged.")
