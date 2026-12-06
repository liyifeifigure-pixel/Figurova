export {
  cancelThemeReveal,
  coverRadius,
  defaultRevealDuration,
  prefersReducedMotion,
  revealOriginFromEvent,
  runThemeReveal,
  supportsThemeReveal,
  type PointerLikeEvent,
  type RevealOrigin,
  type ThemeRevealOptions,
} from "./theme-reveal";

export { useThemeReveal, type ThemeRevealApi, type ThemeRevealConfig } from "./useThemeReveal";

// 全局伪元素规则随模块一起引入，使用者不必记得单独 import
import "./theme-reveal.css";