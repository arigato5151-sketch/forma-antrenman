from pathlib import Path
import subprocess
folder=Path(__file__).resolve().parent/'output'/'referans2'
indices=[17]*16+list(range(17,69))+[68]*20+list(range(68,16,-1))+[17]*4
assert len(indices)==144
with subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-framerate','24','-vcodec','png','-i','-','-c:v','libx264','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',str(folder/'FORMA-Lat-Pulldown.mp4')],stdin=subprocess.PIPE) as proc:
 for i in indices:
  proc.stdin.write((folder/'frames'/f'frame_{i:04d}.png').read_bytes())
assert proc.returncode==0
