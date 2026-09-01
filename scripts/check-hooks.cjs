// React Hooks 静态检查（项目自带，无需 ESLint 依赖）
//
// 专门拦截两类会导致「白屏、无任何提示」的致命错误：
//   [H1] early-return 之后还有 Hook 调用
//        → React 抛 "Rendered more hooks than during the previous render"，整棵树卸载
//   [H2] Hook 回调里引用了组件内「更靠后才 const/let 声明」的变量
//        → 若渲染在声明之前 early-return，effect 执行时踩暂时性死区(TDZ)，抛 ReferenceError
//
// 用法: node scripts/check-hooks.cjs   (有问题时 exit 1)

const fs = require("fs");
const path = require("path");
const ts = require("typescript");

const ROOT = path.resolve(__dirname, "..");
// 可传入目录参数（用于自检 fixture），默认扫描 src
const SRC = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, "src");

const HOOK_RE = /^use[A-Z]/;
// 这些 Hook 接受回调，需要做 TDZ 检查
const CALLBACK_HOOKS = new Set(["useEffect", "useLayoutEffect", "useMemo", "useCallback"]);

function walkFiles(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walkFiles(p, out);
    else if (/\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

/** 收集节点子树内的 Hook 调用，遇到嵌套函数则不再下探（那是另一个作用域/组件） */
function findHookCalls(node, hooks = []) {
  const visit = (n, isRoot) => {
    if (!isRoot && (ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isArrowFunction(n))) {
      return; // 跳过嵌套函数体
    }
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && HOOK_RE.test(n.expression.text)) {
      hooks.push({ name: n.expression.text, node: n });
    }
    ts.forEachChild(n, (c) => visit(c, false));
  };
  visit(node, true);
  return hooks;
}

/** 判断一个顶层语句是否构成 early return（return 语句，或 if 分支里 return） */
function isEarlyReturn(stmt) {
  if (ts.isReturnStatement(stmt)) return true;
  if (ts.isIfStatement(stmt)) {
    let found = false;
    const scan = (n) => {
      if (ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isArrowFunction(n)) return;
      if (ts.isReturnStatement(n)) found = true;
      ts.forEachChild(n, scan);
    };
    scan(stmt);
    return found;
  }
  return false;
}

/** 收集一个语句里声明的顶层变量名 */
function declaredNames(stmt) {
  const names = [];
  if (ts.isVariableStatement(stmt)) {
    for (const d of stmt.declarationList.declarations) {
      const collect = (nameNode) => {
        if (ts.isIdentifier(nameNode)) names.push(nameNode.text);
        else if (ts.isObjectBindingPattern(nameNode) || ts.isArrayBindingPattern(nameNode)) {
          for (const el of nameNode.elements) {
            if (ts.isBindingElement(el)) collect(el.name);
          }
        }
      };
      collect(d.name);
    }
  }
  return names;
}

/** 收集某个绑定名（可能是解构模式）里的所有标识符 */
function collectBindingNames(nameNode, out) {
  if (!nameNode) return;
  if (ts.isIdentifier(nameNode)) out.add(nameNode.text);
  else if (ts.isObjectBindingPattern(nameNode) || ts.isArrayBindingPattern(nameNode)) {
    for (const el of nameNode.elements) {
      if (ts.isBindingElement(el)) collectBindingNames(el.name, out);
    }
  }
}

/** 收集回调子树内部自己声明的名字（参数 / 局部变量 / for-of / 函数名 / catch），这些会遮蔽外层 */
function locallyDeclaredNames(node) {
  const out = new Set();
  const visit = (n) => {
    if (ts.isParameter(n)) collectBindingNames(n.name, out);
    else if (ts.isVariableDeclaration(n)) collectBindingNames(n.name, out);
    else if (ts.isFunctionDeclaration(n) && n.name) out.add(n.name.text);
    else if (ts.isCatchClause(n) && n.variableDeclaration) collectBindingNames(n.variableDeclaration.name, out);
    ts.forEachChild(n, visit);
  };
  visit(node);
  return out;
}

/** 收集节点子树内「自由引用」的标识符名（排除回调内部自己声明/遮蔽的） */
function referencedNames(node) {
  const names = new Set();
  const shadowed = locallyDeclaredNames(node);
  const visit = (n) => {
    if (ts.isIdentifier(n)) {
      const parent = n.parent;
      // 跳过属性访问的属性名 (obj.foo 里的 foo)
      if (parent && ts.isPropertyAccessExpression(parent) && parent.name === n) return;
      if (parent && ts.isPropertyAssignment(parent) && parent.name === n) return;
      // 跳过声明位置本身
      if (parent && (ts.isParameter(parent) || ts.isVariableDeclaration(parent)) && parent.name === n) return;
      if (parent && ts.isBindingElement(parent) && parent.name === n) return;
      if (!shadowed.has(n.text)) names.add(n.text);
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return names;
}

/** 检查一个组件函数体 */
function checkComponentBody(body, compName, sf, problems) {
  if (!body || !ts.isBlock(body)) return;
  const stmts = body.statements;

  // 先找第一个 early return 的位置
  let firstReturnIdx = -1;
  for (let i = 0; i < stmts.length; i++) {
    if (isEarlyReturn(stmts[i])) {
      firstReturnIdx = i;
      break;
    }
  }

  // 建立「顶层变量名 → 声明所在语句序号」
  const declIdx = new Map();
  for (let i = 0; i < stmts.length; i++) {
    for (const nm of declaredNames(stmts[i])) {
      if (!declIdx.has(nm)) declIdx.set(nm, i);
    }
  }

  for (let i = 0; i < stmts.length; i++) {
    const hooks = findHookCalls(stmts[i]);
    if (hooks.length === 0) continue;

    for (const h of hooks) {
      const { line } = sf.getLineAndCharacterOfPosition(h.node.getStart(sf));

      // [H1] early return 之后还有 Hook
      if (firstReturnIdx !== -1 && i > firstReturnIdx) {
        const { line: rl } = sf.getLineAndCharacterOfPosition(stmts[firstReturnIdx].getStart(sf));
        problems.push(
          `[H1] ${compName}: ${h.name}() 在第 ${line + 1} 行，位于第 ${rl + 1} 行的 early-return 之后。` +
            `\n     → React 会抛 "Rendered more hooks than during the previous render"，整页白屏。请把该 Hook 移到所有 return 之前。`
        );
      }

      // [H2] Hook 回调引用了更靠后声明的顶层变量（TDZ 风险）
      if (CALLBACK_HOOKS.has(h.name) && h.node.arguments.length > 0) {
        const cb = h.node.arguments[0];
        if (ts.isArrowFunction(cb) || ts.isFunctionExpression(cb)) {
          for (const ref of referencedNames(cb.body)) {
            const di = declIdx.get(ref);
            if (di !== undefined && di > i) {
              const { line: dl } = sf.getLineAndCharacterOfPosition(stmts[di].getStart(sf));
              problems.push(
                `[H2] ${compName}: ${h.name}()（第 ${line + 1} 行）回调引用了变量 "${ref}"，` +
                  `但它在第 ${dl + 1} 行才声明。` +
                  `\n     → 若渲染在声明前 early-return，该绑定处于暂时性死区，effect 执行时抛 ReferenceError 导致白屏。`
              );
            }
          }
        }
      }
    }
  }
}

function main() {
  const files = walkFiles(SRC);
  const problems = [];
  let compCount = 0;

  for (const file of files) {
    const text = fs.readFileSync(file, "utf8");
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const rel = path.relative(ROOT, file);

    const visit = (node) => {
      // function Foo() {}
      if (ts.isFunctionDeclaration(node) && node.name && /^[A-Z]/.test(node.name.text)) {
        compCount++;
        const sub = [];
        checkComponentBody(node.body, `${rel} · ${node.name.text}`, sf, sub);
        problems.push(...sub);
      }
      // const Foo = () => {}
      if (ts.isVariableStatement(node)) {
        for (const d of node.declarationList.declarations) {
          if (
            ts.isIdentifier(d.name) &&
            /^[A-Z]/.test(d.name.text) &&
            d.initializer &&
            (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))
          ) {
            compCount++;
            const sub = [];
            checkComponentBody(d.initializer.body, `${rel} · ${d.name.text}`, sf, sub);
            problems.push(...sub);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }

  console.log(`扫描 ${files.length} 个源文件，检查 ${compCount} 个组件函数。`);
  if (problems.length === 0) {
    console.log("✅ Hooks 检查通过：无 early-return 后调用 Hook，无 Hook 回调 TDZ 引用。");
    process.exit(0);
  }
  console.log(`\n❌ 发现 ${problems.length} 处问题：\n`);
  for (const p of problems) console.log("  " + p + "\n");
  process.exit(1);
}

main();
