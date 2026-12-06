/**
 * 竖版开关。
 *
 * 由构建期的 VITE_LAYOUT 决定（见 build-portrait.cmd），运行时不再变化，
 * 所以可以直接当常量用，不必走 Context。横版与竖版共用同一份业务代码，
 * 差异只落在外壳形态和几处间距上。
 */
export const IS_PORTRAIT = import.meta.env.VITE_LAYOUT === "portrait";

/** 页面外边距：竖版窗口只有 460px 宽，收一档 */
export const pageGutter = IS_PORTRAIT ? "p-4" : "p-6";

/**
 * 块间距：与页面边距同一档（竖版 16、横版 24）。
 *
 * 进度条、卡片、选项、底部按钮之间都用它，离边框的距离也是它 ——
 * 一屏里只有一套间距，视觉节奏才不会一段紧一段松。
 */
export const sectionGap = IS_PORTRAIT ? "gap-4" : "gap-6";

/** 底部操作区与上方内容的间距，同样取这一档 */
export const sectionGapTop = IS_PORTRAIT ? "pt-4" : "pt-6";

/** 判定按钮排布：横版一行四个，竖版两行两个 */
export const gradeColumns = IS_PORTRAIT ? "grid-cols-2" : "grid-cols-4";

/** 选项列表排布：横版一行四个，竖版自上而下一列 */
export const optionColumns = IS_PORTRAIT ? "grid-cols-1" : "grid-cols-4";

/** 挑战分组网格：竖版一行三个，横版一行六个 */
export const groupColumns = IS_PORTRAIT ? "grid-cols-3" : "grid-cols-6";