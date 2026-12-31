import {writeFileSync} from "node:fs";
// Original two-pulse buzzer. No samples or external inputs.
const rate=44100, count=Math.round(rate*0.405);
const wav=Buffer.alloc(44+count*2);
wav.write("RIFF"); wav.writeUInt32LE(wav.length-8,4); wav.write("WAVEfmt ",8);
wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
wav.writeUInt32LE(rate,24); wav.writeUInt32LE(rate*2,28); wav.writeUInt16LE(2,32);
wav.writeUInt16LE(16,34); wav.write("data",36); wav.writeUInt32LE(count*2,40);
for(const [start,duration,hz] of [[0,0.156,151],[0.196,0.193,133]]){
  let phase=0;
  for(let i=0;i<duration*rate;i++){
    const t=i/rate;
    phase+=2*Math.PI*hz*(1.02-0.058*t/duration)/rate;
    const envelope=Math.min(1,t/0.009,(duration-t)/0.034);
    const wave=[1,.55,.32,.12,.09,.13,.08,.05].reduce((v,a,k)=>v+a*Math.sin((k+1)*phase),0);
    wav.writeInt16LE(Math.round(8600*envelope*Math.tanh(1.15*wave)),44+2*(Math.round(start*rate)+i));
  }
}
writeFileSync(new URL("../src/assets/answer-wrong.wav",import.meta.url),wav);
