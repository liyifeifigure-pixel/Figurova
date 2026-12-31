import { createServer } from "node:http";
import { readFileSync, mkdtempSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";

function probe() {
  const reads = {};
  const tones = [];
  const play = HTMLMediaElement.prototype.play;
  let decoded = false;
  HTMLMediaElement.prototype.play = function(...args) {
    if (this.src.includes("answer-wrong")) {
      assert(Math.abs(this.volume - 0.4) < 0.001, "wrong volume");
      tones.push(0);
      this.addEventListener("playing", () => { decoded = this.duration > 0.3 && this.duration < 0.5; }, {once:true});
    }
    return play.apply(this, args);
  };
  const start = OscillatorNode.prototype.start;
  const buses = new WeakSet();
  const targets = new WeakMap();
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(target, ...args) {
    targets.set(this, target);
    return connect.call(this, target, ...args);
  };
  OscillatorNode.prototype.start = function(...args) {
    const bus = targets.get(targets.get(this));
    if (bus && !buses.has(bus)) {
      buses.add(bus);
      tones.push(this.frequency.value);
    }
    return start.apply(this, args);
  };
  const pause = () => new Promise(r => setTimeout(r, 20));
  async function answer() {
    await wait(() => document.querySelector("[data-option-id] button"));
    for (const option of document.querySelectorAll("[data-option-id] button")) {
      const before = tones.length;
      option.click();
      await pause();
      assert(tones.length === before+1,"missing feedback "+tones+" "+option.innerText);
      option.click();
      await pause();
      assert(tones.length === before+1,"repeated feedback");
      if (tones.at(-1)>450) return;
    }
    throw Error("no correct feedback");
  }
  for (const method of ["get", "getAll", "getAllKeys"]) {
    const original = IDBObjectStore.prototype[method];
    IDBObjectStore.prototype[method] = function(...args) {
      const key = this.name + "." + method;
      reads[key] = (reads[key] || 0) + 1;
      return original.apply(this, args);
    };
  }
  const report = text => fetch("/report?" + encodeURIComponent(text));
  window.onerror = message => report("FAIL " + message);
  window.onunhandledrejection = e => report("FAIL " + e.reason.stack+" "+document.body.innerText.slice(0,200));
  const wait = async fn => {
    for(let i=0;i<120;i++) {
      if(fn()) return;
      await new Promise(r=>setTimeout(r,50));
    }
    throw Error(String(fn)+" "+location.hash+" "+document.body.innerText.slice(0,200));
  };
  const button = text => [...document.querySelectorAll("button")].find(b=>b.textContent.includes(text) || b.ariaLabel===text);
  const assert = (ok, msg) => {if(!ok) throw Error(msg+" "+JSON.stringify(reads))};
  const page = async (path, label) => {
    location.hash = "/"+path;
    await wait(()=>document.body.innerText.includes(label));
  };
  window.addEventListener("load", async ()=>{
    if (!sessionStorage.warm) {
      await wait(()=>button("去词库选一本"));
      assert(!reads["wordbooks.getAll"], "cold read");
      await page("library","加入学习");
      await wait(()=>button("加入学习"));
      assert(!reads["wordbooks.get"],"catalog read");
      button("加入学习").click();
      await wait(()=>button("生成日程并开始"));
      button("生成日程并开始").click();
      await wait(()=>button("移出学习"));
      await page("today","开始");
      await wait(()=>localStorage.getItem("figurova.studySession"));
      await report("cold "+JSON.stringify(reads));
      sessionStorage.warm="1";
      location.reload();
      return;
    }
    await wait(()=>button("开始"));
    assert(!performance.getEntriesByType("resource").some(r=>/Page-.*js/.test(r.name)), "route loaded early");
    assert(reads["wordbooks.get"]===1 && !reads["wordbooks.getAll"] && !reads["plans.getAll"], "warm read");
    await report("warm "+JSON.stringify(reads));
    await page("stats","今日到期");
    await page("settings","读音音量");
    assert(!/赞助|单词卡的英文词形|单词卡释义|自动朗读|越小越慢/.test(document.body.innerText), "settings copy");
    assert(document.querySelectorAll('input[type="range"]').length === 5, "settings sliders");
    const sliders = [...document.querySelectorAll('input[type="range"]')];
    const labels = sliders.map(el => el.labels[0]);
    for (const name of ["主题","长按删除键清空","数据备份"]) {
      labels.push([...document.querySelectorAll("span")].find(el=>el.textContent===name));
    }
    const styles = labels.map(el=>{
      const style = getComputedStyle(el);
      return [style.fontFamily,style.fontSize,style.fontWeight,style.lineHeight,style.color].join("/");
    });
    const left = sliders.map(el=>Math.round(el.getBoundingClientRect().left));
    await report("settings labels: "+new Set(styles).size+" styles, slider x: "+left);
    assert(new Set(styles).size===1 && new Set(left).size===1,"settings alignment");
    const cursor = name => getComputedStyle(document.documentElement).getPropertyValue("--cursor-"+name);
    const initial = cursor("arrow");
    for (const name of ["arrow","arrow-down","hand","press","text","grab","hold","ban"]) {
      const img = new Image();
      img.src = cursor(name).split('"')[1];
      await img.decode();
      assert(img.width===26 && img.height===26, name);
    }
    button("极光").click();
    await wait(()=>cursor("arrow")!==initial);
    const pointer = matchMedia("(any-pointer: fine)").matches;
    if(pointer) {
      const surface = document.body;
      const read = () => getComputedStyle(surface).cursor;
      const idle = read();
      const mouse = (type,button) => surface.dispatchEvent(new MouseEvent(type,{button,bubbles:true,cancelable:true}));
      mouse("mousedown",2);
      assert(!mouse("contextmenu",2),"browser menu");
      mouse("mouseup",2);
      assert(read()===idle,"right click cursor");
      mouse("mousedown",0);
      await wait(()=>read().includes("0.820"));
      assert(!decodeURIComponent(read()).includes('translate(-3 -3)" fill='),"press recolor");
      mouse("mouseup",0);
      await wait(()=>read()===idle);
      mouse("mousedown",0);
      mouse("mouseup",0);
      await wait(()=>read().includes("scale"));
      await wait(()=>read()===idle);
      await report("cursor press, quick tap, release and context menu PASS");
      assert(getComputedStyle(document.body).cursor.includes("3 3, default"),"arrow");
      assert(getComputedStyle(button("极光")).cursor.includes("10 3, pointer"),"hand");
      assert(getComputedStyle(document.querySelector('input[type="range"]')).cursor.includes("13 13, grab"),"range");
    }
    await report("8 cursors decoded, theme changed, fine pointer: "+pointer);
    await page("stats","今日到期");
    assert(reads["progress.getAll"]===1 && reads["checkins.getAll"]===1,"stats repeat");
    await page("library","移出学习");
    await page("challenge","第 1 组");
    button("第 1 组").click();
    await wait(()=>location.hash.startsWith("#/challenge/") && document.querySelectorAll("main button").length>=4 && !button("第 1 组"));
    assert(reads["challengeGroups.get"]===2, "challenge play");
    await answer();
    await page("today","开始");
    button("开始").click();
    await answer();
    await wait(()=>button("关闭声音"));
    button("关闭声音").click();
    await wait(()=>button("打开声音"));
    await page("challenge","第 1 组");
    button("第 1 组").click();
    await wait(()=>document.querySelector("main > div.relative [data-option-id] button"));
    const before=tones.length;
    document.querySelector("main > div.relative [data-option-id] button").click();
    await pause();
    assert(tones.length===before,"mute");
    await report("audio "+tones.join(","));
    await page("library","移出学习");
    const previews = [...document.querySelectorAll("button")].filter(b=>b.textContent.includes("查看全部"));
    assert(previews.length===8,"catalog size");
    previews[1].click();
    await wait(()=>document.querySelector('[role="dialog"] li'));
    await report("PASS "+JSON.stringify(reads));
  });
}
const root=resolve("dist");
const server=createServer((req,res)=>{
  if(req.url.startsWith("/report?")){
    const message=decodeURIComponent(req.url.slice(8));
    console.log(message);
    res.end();
    if(/^(PASS|FAIL)/.test(message)) finish(message.startsWith("PASS"));
    return;
  }
  const file=resolve(root,"."+ (req.url==="/" ? "/index.html":req.url));
  if(!file.startsWith(root+sep)){res.writeHead(404).end();return}
  try {
    const ext=extname(file);
    res.setHeader("Content-Type",({".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".json":"application/json",".woff2":"font/woff2",".png":"image/png",".wav":"audio/wav"})[ext]||"application/octet-stream");
    const data=readFileSync(file);
    res.end(ext===".html"?data.toString().replace("<head>","<head><script>("+probe+")()</script>"):data);
  } catch {res.writeHead(404).end()}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const child=spawn(process.env.EDGE_PATH||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",["--headless","--autoplay-policy=no-user-gesture-required","--no-first-run","--user-data-dir="+mkdtempSync(join(tmpdir(),"fig-ui-")),"http://127.0.0.1:"+server.address().port+"/"],{windowsHide:true});
const timer=setTimeout(()=>finish(false),30000);
function finish(ok){clearTimeout(timer);child.kill();server.close();server.closeAllConnections();process.exitCode=ok?0:1}
