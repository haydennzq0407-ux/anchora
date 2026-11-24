// 通用 SVG 加载动画；className 允许调用处控制大小等样式。
export default function Spinner({ className = "h-4 w-4" }: { className?: string }) { // 默认导出函数；可选className默认高宽各4单位。
  return ( // 返回SVG矢量图。
    <svg
      className={`animate-spin ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >{/* className模板字符串合并旋转动画和外部样式；viewBox定义24×24坐标；fill=填充；aria-hidden隐藏装饰图。 */}
      {/* 圆形底轨保持低透明度，表示完整的旋转路径。 */}
      {/* circle通过圆心坐标和半径绘制圆形底轨。 */}
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="3"
        className="opacity-20"
      />{/* cx/cy=圆心坐标；r=半径；stroke=描边颜色；strokeWidth=线宽；/>自闭合。 */}
      {/* 只绘制一段较亮的弧线，配合 animate-spin 形成加载效果。 */}
      {/* path的d属性包含SVG弧线绘制指令。 */}
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />{/* strokeLinecap=线端圆角；其余stroke属性控制描边；/>结束元素。 */}
    </svg>
  );
}
