import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';

import { exerciseImages } from '@/data/exerciseImages';
import { ensureVideoCached, getCachedVideoUri } from '@/data/videoCache';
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

function ExerciseLoopVideo({
  source,
  autoPlay = true,
  showControls = false,
  onError,
}: {
  source: number | string;
  autoPlay?: boolean;
  showControls?: boolean;
  onError?: () => void;
}) {
  const [playing, setPlaying] = useState(autoPlay);
  const player = useVideoPlayer(source, (videoPlayer) => {
    videoPlayer.loop = true;
    videoPlayer.muted = true;
    if (autoPlay) {
      videoPlayer.play();
    }
  });

  useEffect(() => {
    if (!onError) return;
    const subscription = player.addListener('statusChange', (event) => {
      if (event.status === 'error') {
        onError();
      }
    });
    return () => subscription.remove();
  }, [onError, player]);

  const togglePlayback = () => {
    if (playing) {
      player.pause();
      setPlaying(false);
    } else {
      player.play();
      setPlaying(true);
    }
  };

  return (
    <View style={styles.videoWrap}>
      <VideoView
        player={player}
        onFirstFrameRender={() => {
          if (playing) player.play();
        }}
        style={styles.video}
        contentFit="contain"
        nativeControls={false}
        allowsPictureInPicture={false}
      />
      {showControls ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={playing ? 'Videoyu duraklat' : 'Videoyu oynat'}
          onPress={togglePlayback}
          style={styles.videoToggle}
        >
          <Text style={styles.videoToggleText}>{playing ? '❚❚ Duraklat' : '▶ Oynat'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ExerciseAnimationPreview({
  exerciseId,
  compact = false,
  variant = 'card',
  showControls = false,
  showPoseLabels = false,
}: {
  exerciseId: string;
  compact?: boolean;
  variant?: 'card' | 'detail';
  showControls?: boolean;
  showPoseLabels?: boolean;
}) {
  const media = exerciseImages[exerciseId];
  const [fade] = useState(() => new Animated.Value(0));
  const [reduceMotion, setReduceMotion] = useState(false);
  const [downloadedVideo, setDownloadedVideo] = useState<{ id: string; uri: string } | null>(null);
  const [failedVideoId, setFailedVideoId] = useState<string | null>(null);

  const localCachedUri = media?.video == null && media?.hasVideo ? getCachedVideoUri(exerciseId) : null;
  const resolvedVideoUri =
    localCachedUri ?? (downloadedVideo?.id === exerciseId ? downloadedVideo.uri : null);
  const videoFailed = failedVideoId === exerciseId;

  useEffect(() => {
    if (!media || media.video != null || !media.hasVideo || localCachedUri) return;
    let active = true;
    void ensureVideoCached(exerciseId).then((uri) => {
      if (active && uri) {
        setDownloadedVideo({ id: exerciseId, uri });
      }
    });
    return () => {
      active = false;
    };
  }, [exerciseId, localCachedUri, media]);

  const activeVideoSource: number | string | null =
    media?.video != null
      ? media.video
      : !videoFailed && resolvedVideoUri
        ? resolvedVideoUri
        : null;

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduceMotion(enabled);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!media || activeVideoSource != null || reduceMotion) return;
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
  }, [activeVideoSource, fade, media, reduceMotion]);

  if (!media) return null;

  const isDetail = variant === 'detail';

  return (
    <View
      style={[
        styles.frame,
        compact && styles.frameCompact,
        isDetail && styles.frameDetail,
        activeVideoSource != null && (isDetail ? styles.videoFrameDetail : styles.videoFrame),
      ]}
    >
      {activeVideoSource != null ? (
        <ExerciseLoopVideo
          key={`${exerciseId}-${typeof activeVideoSource === 'string' ? activeVideoSource : 'local'}-${reduceMotion ? 'paused' : 'play'}`}
          source={activeVideoSource}
          autoPlay={!reduceMotion}
          showControls={showControls}
          onError={() => setFailedVideoId(exerciseId)}
        />
      ) : (
        <>
          <Image source={media.start} style={styles.pose} resizeMode="contain" />
          <Animated.Image source={media.peak} style={[styles.pose, styles.peakPose, { opacity: fade }]} resizeMode="contain" />
          {showPoseLabels ? (
            <View style={styles.poseLabels}>
              <View style={styles.poseLabel}><Text style={styles.poseLabelText}>BAŞLANGIÇ</Text></View>
              <View style={styles.poseLabel}><Text style={styles.poseLabelText}>TEPE</Text></View>
            </View>
          ) : null}
          <View style={styles.badge}>
            <View style={styles.badgeDot} />
            <Text style={styles.badgeText}>{isDetail ? 'YUMUŞAK GEÇİŞ' : 'HAREKET ÖNİZLEME'}</Text>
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
  frameDetail: {
    aspectRatio: 1.08,
    backgroundColor: '#242427',
    borderRadius: 26,
    borderWidth: 0,
    marginBottom: 17,
  },
  videoFrame: {
    backgroundColor: '#1B1B1D',
  },
  videoFrameDetail: {
    aspectRatio: 1,
    backgroundColor: '#1B1B1D',
    borderRadius: 0,
    borderWidth: 0,
    marginBottom: 17,
  },
  videoWrap: {
    height: '100%',
    position: 'relative',
    width: '100%',
  },
  video: {
    height: '100%',
    width: '100%',
  },
  videoToggle: {
    backgroundColor: '#000000B0',
    borderColor: '#FFFFFF33',
    borderRadius: radius.pill,
    borderWidth: 1,
    bottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    position: 'absolute',
    right: 12,
    zIndex: 3,
  },
  videoToggleText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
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
  poseLabels: {
    bottom: 13,
    flexDirection: 'row',
    justifyContent: 'space-between',
    left: 13,
    position: 'absolute',
    right: 13,
    zIndex: 2,
  },
  poseLabel: {
    backgroundColor: '#FFFFFFD9',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  poseLabelText: {
    color: colors.background,
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1,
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
