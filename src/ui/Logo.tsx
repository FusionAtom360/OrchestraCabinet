import fullColor from '../assets/tmu-logo-full-color.svg';
import onNavy from '../assets/tmu-logo-on-navy.svg';

// The supplied logo files, shown as-is. Width is set from the file's own proportions and never
// below the brand manual's 108 px minimum for the logotype.
export function Logo({ background }: { background: 'white' | 'navy' }) {
  return (
    <img
      className="logo"
      src={background === 'navy' ? onNavy : fullColor}
      alt="The Master's University"
      width={120}
      height={63}
    />
  );
}
