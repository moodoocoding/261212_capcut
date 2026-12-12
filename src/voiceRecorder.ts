// Use the same browser encoder for narration and the optional device check.
export function voiceRecorder(stream:MediaStream) {
  const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']
    .find(type => MediaRecorder.isTypeSupported(type))
  return new MediaRecorder(stream, mimeType ? {mimeType} : {})
}
