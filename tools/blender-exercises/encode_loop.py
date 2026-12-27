"""Encode a forward Blender image sequence and its reverse as a seamless loop."""
import argparse
from pathlib import Path
import shutil
import subprocess


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output-dir", type=Path, default=Path(__file__).parent / "output")
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--fps", type=int, default=24)
    args = parser.parse_args()
    if args.fps < 1:
        parser.error("fps must be positive")
    frames = args.output_dir / "frames"
    files = sorted(frames.glob("frame_*.png"))
    if len(files) < 3 or any(p.name != f"frame_{i:04d}.png" for i, p in enumerate(files, 1)):
        parser.error("Expected at least three consecutive frames starting at frame_0001.png")
    ffmpeg = shutil.which(args.ffmpeg)
    if not ffmpeg:
        parser.error("FFmpeg not found. Pass its executable path with --ffmpeg.")
    # Omit the endpoints from the reverse half to avoid a pause at the turnarounds.
    reverse_end = len(files) - 1
    filters = (f"[0:v]split[f][r];[r]reverse,trim=start_frame=1:end_frame={reverse_end},"
               "setpts=PTS-STARTPTS[b];[f][b]concat=n=2:v=1:a=0,format=yuv420p[v]")
    target = args.output_dir / "lat-pulldown-preview.mp4"
    subprocess.run([ffmpeg, "-y", "-framerate", str(args.fps), "-start_number", "1",
                    "-i", str(frames / "frame_%04d.png"), "-filter_complex_threads", "1",
                    "-filter_complex", filters, "-map", "[v]", "-r", str(args.fps),
                    "-c:v", "libx264", "-crf", "19", "-preset", "medium",
                    "-movflags", "+faststart", "-an", str(target)], check=True)
    print(target.resolve())


if __name__ == "__main__":
    main()
