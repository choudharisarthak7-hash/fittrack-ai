/**
 * FitTrack AI - Repeatable Recorded-Video Validation Telemetry & Report Builder
 * Computes real measured metrics from MediaPipe Pose + poseAnalyzer + voiceCoach runs.
 */

export function createValidationTracker(exerciseName, cameraView = 'front', expectedReps = null, expectedFault = '') {
  return {
    exerciseName,
    cameraView,
    expectedReps: expectedReps !== null && expectedReps !== '' ? Number(expectedReps) : null,
    expectedFault: expectedFault || '',
    startedAt: new Date().toISOString(),
    finishedAt: null,
    totalFrames: 0,
    detectedFrames: 0,
    readyFrames: 0,
    confidenceSum: 0,
    minConfidence: 100,
    maxConfidence: 0,
    validReps: 0,
    invalidReps: 0,
    incompleteReps: 0,
    faultCounts: {},
    repEvents: [],
    voiceAlerts: [],
  };
}

export function recordValidationFrame(tracker, analysis, voiceEvent = null) {
  if (!tracker) return;
  tracker.totalFrames += 1;

  if (analysis?.detected) {
    tracker.detectedFrames += 1;
    const conf = Number(analysis.confidence || 0);
    tracker.confidenceSum += conf;
    if (conf < tracker.minConfidence) tracker.minConfidence = conf;
    if (conf > tracker.maxConfidence) tracker.maxConfidence = conf;
    if (analysis.cameraPositionStatus === 'READY') {
      tracker.readyFrames += 1;
    }
  }

  if (analysis?.warning && analysis.cameraPositionStatus === 'READY') {
    tracker.faultCounts[analysis.warning] = (tracker.faultCounts[analysis.warning] || 0) + 1;
  }

  if (analysis?.repCompleted) {
    const outcome = analysis.repOutcome || (analysis.repValid ? 'CORRECT' : 'INCORRECT');
    if (outcome === 'CORRECT') tracker.validReps += 1;
    else if (outcome === 'INCOMPLETE') tracker.incompleteReps += 1;
    else tracker.invalidReps += 1;

    tracker.repEvents.push({
      index: tracker.repEvents.length + 1,
      outcome,
      formScore: analysis.formScore,
      errors: analysis.repErrors || (analysis.warning ? [analysis.warning] : []),
      durationMs: analysis.repDurationMs || 0,
      confidence: analysis.confidence || 0,
    });
  }

  if (voiceEvent) {
    tracker.voiceAlerts.push({
      text: voiceEvent.text,
      lang: voiceEvent.lang,
      type: voiceEvent.type,
      frame: tracker.totalFrames,
    });
  }
}

export function finalizeValidationReport(tracker) {
  tracker.finishedAt = new Date().toISOString();
  const avgConfidence =
    tracker.detectedFrames > 0 ? Math.round((tracker.confidenceSum / tracker.detectedFrames) * 10) / 10 : 0;
  const detectionRatePct =
    tracker.totalFrames > 0 ? Math.round((tracker.detectedFrames / tracker.totalFrames) * 1000) / 10 : 0;

  let repCountAccuracyPct = null;
  let falsePositiveRatePct = null;
  let missedDetectionRatePct = null;

  if (tracker.expectedReps !== null && tracker.expectedReps > 0) {
    const totalObserved = tracker.validReps + tracker.invalidReps;
    const matched = Math.min(tracker.expectedReps, tracker.validReps);
    repCountAccuracyPct = Math.round((matched / tracker.expectedReps) * 1000) / 10;
    const falsePositives = Math.max(0, totalObserved - tracker.expectedReps);
    falsePositiveRatePct = Math.round((falsePositives / Math.max(1, totalObserved)) * 1000) / 10;
    const missed = Math.max(0, tracker.expectedReps - totalObserved);
    missedDetectionRatePct = Math.round((missed / tracker.expectedReps) * 1000) / 10;
  }

  return {
    ...tracker,
    avgConfidence,
    minConfidence: tracker.detectedFrames > 0 ? tracker.minConfidence : 0,
    maxConfidence: tracker.detectedFrames > 0 ? tracker.maxConfidence : 0,
    detectionRatePct,
    repCountAccuracyPct,
    falsePositiveRatePct,
    missedDetectionRatePct,
  };
}

export function formatValidationMarkdown(report) {
  const faultsList = Object.entries(report.faultCounts || {})
    .map(([k, v]) => `- \`${k}\`: ${v} frames`)
    .join('\n');

  const repLines = (report.repEvents || [])
    .map(
      (r) =>
        `| ${r.index} | ${r.outcome} | ${r.formScore}% | ${r.durationMs} ms | ${r.confidence}% | ${(r.errors || []).join(', ') || 'None'} |`
    )
    .join('\n');

  return `# FitTrack AI — Recorded Video Validation Report

- **Exercise:** ${report.exerciseName}
- **Camera View Mode:** ${report.cameraView}
- **Started:** ${report.startedAt}
- **Finished:** ${report.finishedAt}
- **Total Frames Processed:** ${report.totalFrames}
- **Pose Detection Rate:** ${report.detectionRatePct}% (${report.detectedFrames} / ${report.totalFrames} frames)
- **Landmark Tracking Confidence:** Avg ${report.avgConfidence}% (Min ${report.minConfidence}%, Max ${report.maxConfidence}%)

## Repetition & Form Metrics
- **Expected Reps:** ${report.expectedReps ?? 'Not specified'}
- **Measured Valid Reps:** ${report.validReps}
- **Measured Invalid Reps:** ${report.invalidReps}
- **Measured Incomplete Reps:** ${report.incompleteReps}
- **Expected Fault Scenario:** ${report.expectedFault || 'Not specified'}
- **Valid Rep Match vs Expected:** ${report.repCountAccuracyPct !== null ? `${report.repCountAccuracyPct}%` : 'N/A'}
- **False-Positive Rate:** ${report.falsePositiveRatePct !== null ? `${report.falsePositiveRatePct}%` : 'N/A'}
- **Missed Detection Rate:** ${report.missedDetectionRatePct !== null ? `${report.missedDetectionRatePct}%` : 'N/A'}

## Detected Form Faults
${faultsList || '- None'}

## Voice Alerts Triggered (${(report.voiceAlerts || []).length})
${(report.voiceAlerts || []).map((v) => `- [${v.lang}] (${v.type}) Frame ${v.frame}: "${v.text}"`).join('\n') || '- None'}

## Per-Rep Event Log
| Rep # | Outcome | Form Score | Duration | Confidence | Errors |
| --- | --- | --- | --- | --- | --- |
${repLines || '| - | No completed reps | - | - | - | - |'}
`;
}
