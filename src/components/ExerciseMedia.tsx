import { useEffect, useState } from 'react';
import { Animated, Image, StyleSheet, Text, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';

import { exerciseImages } from '@/data/exerciseImages';
import { colors, radius } from '@/theme';

export function ExerciseThumb({ exerciseId, size = 64 }: { exerciseId: string; size?: number }) {
  const media = exerciseImages[exerciseId];
  if (!media?.start) {
    return (
      <View style={[styles.thumbPlaceholder, { borderRadius: Math.min(16, Math.round(size * 0.24)), height: size, width: size }]}>
        <Text style={styles.thumbPlaceholderText}>✳</Text>
      </View>
    );
  }

  return (
    <Image
      source={media.start}
      style={[
        styles.thumb,
        { borderRadius: Math.min(16, Math.round(size * 0.24)), height: size, width: size },
      ]}
      resizeMode="cover"
    />
  );
}

function ExerciseLoopVideo({ source }: { source: number }) {
  const player = useVideoPlayer(source, (videoPlayer) => {
    videoPlayer.loop = true;
    videoPlayer.muted = true;
    videoPlayer.play();
  });

  return (
    <VideoView
      player={player}
      onFirstFrameRender={() => player.play()}
      style={styles.video}
      contentFit="contain"
      nativeControls={false}
      allowsPictureInPicture={false}
    />
  );
}

export function ExerciseAnimationPreview({
  exerciseId,
  compact = false,
}: {
  exerciseId: string;
  compact?: boolean;
}) {
  const media = exerciseImages[exerciseId];
  const [fade] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!media || media.video != null) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(800),
        Animated.timing(fade, { toValue: 1, duration: 1100, useNativeDriver: true }),
        Animated.delay(800),
        Animated.timing(fade, { toValue: 0, duration: 1100, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [fade, media]);

  if (!media) return null;

  return (
    <View style={[styles.frame, compact && styles.frameCompact, media.video != null && styles.videoFrame]}>
      {media.video != null ? (
        <ExerciseLoopVideo key={exerciseId} source={media.video} />
      ) : (
        <>
          <Image source={media.start} style={styles.pose} resizeMode="contain" />
          <Animated.Image source={media.peak} style={[styles.pose, styles.peakPose, { opacity: fade }]} resizeMode="contain" />
          <View style={styles.badge}>
            <View style={styles.badgeDot} />
            <Text style={styles.badgeText}>HAREKET ÖNİZLEME</Text>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  thumb: {
    backgroundColor: colors.soft,
  },
  thumbPlaceholder: {
    alignItems: 'center',
    backgroundColor: colors.soft,
    justifyContent: 'center',
  },
  thumbPlaceholderText: {
    color: colors.accentDark,
    fontSize: 18,
    fontWeight: '900',
  },
  frame: {
    aspectRatio: 1.15,
    backgroundColor: '#1B1B1D',
    borderColor: colors.line,
    borderRadius: radius.control,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
    width: '100%',
  },
  frameCompact: {
    aspectRatio: 1.35,
    maxHeight: 260,
  },
  videoFrame: {
    backgroundColor: '#1B1B1D',
  },
  video: {
    height: '100%',
    width: '100%',
  },
  pose: {
    height: '100%',
    left: 0,
    position: 'absolute',
    top: 0,
    width: '100%',
  },
  peakPose: {
    zIndex: 1,
  },
  badge: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    position: 'absolute',
    right: 10,
    top: 10,
    zIndex: 2,
  },
  badgeDot: {
    backgroundColor: colors.background,
    borderRadius: radius.pill,
    height: 5,
    width: 5,
  },
  badgeText: {
    color: colors.background,
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
});
