import os, sys
src = open('game/game.js', encoding='utf-8').read()
part2_path = 'tools/game-part2.js'
if os.path.exists(part2_path):
    part2 = open(part2_path, encoding='utf-8').read()
    bad = "      ctx.globalAlpha = la;\n      ctx.fillStyle = p.color;\n      ctx.globalAlpha = 1;\n"
    good = "      ctx.globalAlpha = la;\n      ctx.fillStyle = p.color;\n"
    if bad in src:
        src = src.replace(bad, good)
    out = src + part2
    if not out.rstrip().endswith('})();') or 'function frame(ts)' not in out or 'function kbDragFromAngle()' not in out:
        print('game.js merge failed')
        sys.exit(1)
    open('game/game.js', 'w', encoding='utf-8', newline='\n').write(out)
    os.remove(part2_path)
else:
    print('game-part2.js already merged')
if os.path.exists('.actions-test.txt'):
    os.remove('.actions-test.txt')
print('merge ok, game.js bytes:', os.path.getsize('game/game.js'))
