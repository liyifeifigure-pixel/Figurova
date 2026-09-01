import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";

// 全局错误兜底：React 渲染期抛错（Hook 顺序错乱、TDZ、undefined 取值等）默认会卸载整棵组件树，
// 表现为「白屏、无任何提示、只能关窗」。有了兜底就能把真实错误显示出来并允许返回，
// 不至于让用户面对一片空白。

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
  stack: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, stack: "" };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // 控制台留一份完整堆栈，便于开发者工具排查
    console.error("[Fiwords] 渲染错误:", error, info.componentStack);
    this.setState({ stack: info.componentStack || "" });
  }

  private reset = () => {
    this.setState({ error: null, stack: "" });
    // 回到首页，避免留在出错路由上反复崩溃
    window.location.hash = "#/";
    window.location.reload();
  };

  render() {
    const { error, stack } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="page">
        <div className="card">
          <div className="card-title">页面出错了</div>
          <p className="muted small">
            这一页在渲染时抛出异常，已被拦截。下面是错误详情，可截图反馈。
          </p>
          <pre
            style={{
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              maxHeight: "40vh",
              overflow: "auto",
              padding: "12px",
              borderRadius: "8px",
              background: "rgb(var(--color-bg))",
              border: "1px solid rgb(var(--color-border))",
              color: "rgb(var(--color-text))",
              fontSize: "12px",
              lineHeight: 1.6,
            }}
          >
            {error.name}: {error.message}
            {stack ? "\n" + stack : ""}
          </pre>
          <div className="row gap">
            <button className="btn btn-primary" onClick={this.reset}>
              返回首页并重载
            </button>
          </div>
        </div>
      </div>
    );
  }
}
