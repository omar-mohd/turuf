import { useEffect, useRef, useState } from 'react';
import { Voice } from './voice.js';

const QUIET = { on: false, speaking: new Set(), muted: new Set(), problem: '' };

/** Keeps voice running from the waiting room to the end of the game. */
export function useVoice(room) {
  const voice = useRef(null);
  const [shown, setShown] = useState(QUIET);
  const seated = Boolean(room.state) && room.status !== 'replaced';

  useEffect(() => {
    if (!seated) return undefined;
    voice.current = new Voice({ ask: room.ask, onChange: setShown });
    const hear = (message) => voice.current?.receive(message);
    room.socket.on('signal', hear);
    return () => { room.socket.off('signal', hear); voice.current.close(); voice.current = null; setShown(QUIET); };
  }, [seated]);

  useEffect(() => { if (room.state) voice.current?.update(room.state.seats, room.state.you); }, [room.state, shown.on]);

  return { ...shown, toggle: () => voice.current?.toggle(), toggleMuted: (name) => voice.current?.toggleMuted(name) };
}

const MicShape = ({ off, ...rest }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...rest}>
    <g fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" /><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3" />
      {off && <path d="M4 3l16 18" />}
    </g>
  </svg>
);

export function MicButton({ voice }) {
  return (
    <>
      {voice.problem && <p className="voicenote" role="alert">{voice.problem}</p>}
      <button className={`mic ${voice.on ? 'on' : ''} ${voice.speaking.has('me') ? 'talking' : ''}`} id="mic" type="button"
        aria-pressed={voice.on} onClick={voice.toggle}>
        <MicShape off={!voice.on} /><span>{voice.on ? 'Mic on' : 'Mic off'}</span>
      </button>
    </>
  );
}

/** Beside another player's face: shows their mic is on, and silences them on this device. */
export function MuteButton({ seat, voice }) {
  if (!seat?.mic) return null;
  const muted = voice.muted.has(seat.name);
  return (
    <button className="mute" type="button" aria-pressed={muted} aria-label={muted ? `Hear ${seat.name} again` : `Mute ${seat.name} for yourself`}
      onClick={() => voice.toggleMuted(seat.name)}>
      <MicShape off={muted} />
    </button>
  );
}

export const isTalking = (seat, voice) => Boolean(voice && seat?.voice && voice.speaking.has(seat.voice) && !voice.muted.has(seat.name));
