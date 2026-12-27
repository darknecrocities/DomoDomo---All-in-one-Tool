import domodomoLogo from '../assets/domodomo.png';

interface LogoProps {
  className?: string;
  size?: number;
  showText?: boolean;
}

export const Logo = ({ className = '', size = 40, showText = true }: LogoProps) => {
  return (
    <div className={`flex items-center gap-3 select-none group ${className}`}>
      <img
        src={domodomoLogo}
        width={size}
        height={size}
        className="transform transition-transform duration-300 group-hover:scale-105 cursor-pointer rounded-xl overflow-hidden shadow-md border border-[#2A2D30]"
        style={{ width: size, height: size, objectFit: 'contain' }}
        alt="DomoDomo Logo"
      />
      {showText && (
        <div className="flex flex-col text-left">
          <div className="flex items-center gap-1.5">
            <span className="font-extrabold text-2xl tracking-tight leading-none text-text font-sans">
              Domo<span className="font-semibold">Domo</span>
            </span>
          </div>
          <span className="text-[9px] uppercase tracking-[0.18em] text-[#72706C] font-bold leading-none mt-1">
            All-in-One Tool Hub
          </span>
        </div>
      )}
    </div>
  );
};
