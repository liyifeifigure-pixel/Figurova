import { useNavigate } from "react-router-dom";
import { IconBack } from "../components/Icons";

export function PrivacyPage() {
  const navigate = useNavigate();

  return (
    <div className="page" style={{ maxWidth: 720, margin: "0 auto", padding: "24px 20px 48px" }}>
      <div className="page-header" style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
        <button className="icon-btn" onClick={() => navigate(-1)}>
          <IconBack />
        </button>
        <h1 className="strong" style={{ fontSize: 22 }}>隐私政策</h1>
      </div>

      <div className="card" style={{ padding: 24, lineHeight: 1.8 }}>
        <p className="muted small" style={{ marginBottom: 20 }}>最后更新：2026-08-31</p>

        <h3 style={{ marginBottom: 8 }}>概述</h3>
        <p style={{ marginBottom: 16 }}>
          Figurova 是一款离线优先的单词学习应用。我们不收集您的任何个人信息，不要求注册账号，不运营任何后端服务器。您的全部学习数据存储在您设备的本地 IndexedDB 中。
        </p>

        <h3 style={{ marginBottom: 8 }}>数据存储</h3>
        <p style={{ marginBottom: 16 }}>
          应用设置、词库、学习进度、打卡记录均存储在浏览器/Electron 的 IndexedDB 中。会话进度（当前学习队列和位置）存储在 localStorage 中。这些数据不会离开您的设备，除非您主动使用导出或同步功能。
        </p>

        <h3 style={{ marginBottom: 8 }}>查词功能</h3>
        <p style={{ marginBottom: 16 }}>
          当您使用内置查词功能时，您查询的单词会通过网络发送到第三方词典服务（MyMemory 翻译 API、Free Dictionary API 或 Wiktionary）。仅查询词会被传输，不包含任何个人身份信息或学习数据。您可以在设置中切换查词平台或避免使用此功能。
        </p>

        <h3 style={{ marginBottom: 8 }}>局域网同步</h3>
        <p style={{ marginBottom: 16 }}>
          局域网同步功能在您主动启用时，通过本地 Wi-Fi 网络在您的设备之间传输学习数据（含词库内容和进度）。数据仅在您的局域网内传输，不经过任何外部服务器。传输完成后数据不留存中转设备。
        </p>

        <h3 style={{ marginBottom: 8 }}>数据导出</h3>
        <p style={{ marginBottom: 16 }}>
          您可以随时在设置中导出记忆文件（MemoryFile），包含您的设置、进度和打卡记录。导出的文件由您自行保管，我们不参与存储或传输。
        </p>

        <h3 style={{ marginBottom: 8 }}>第三方服务</h3>
        <ul style={{ marginBottom: 16, paddingLeft: 20, lineHeight: 2 }}>
          <li><strong>MyMemory 翻译 API</strong> — 用于中英互译查词，仅传输查询词</li>
          <li><strong>Free Dictionary API</strong> — 英文释义查询，仅传输查询词</li>
          <li><strong>Wiktionary REST API</strong> — 词典定义查询，仅传输查询词</li>
        </ul>

        <h3 style={{ marginBottom: 8 }}>语音合成</h3>
        <p style={{ marginBottom: 16 }}>
          单词发音使用设备系统自带的 TTS 引擎（Windows SAPI / Android TextToSpeech / Web Speech API），不涉及云端语音服务。
        </p>

        <h3 style={{ marginBottom: 8 }}>数据删除</h3>
        <p style={{ marginBottom: 16 }}>
          卸载应用或清除浏览器数据将永久删除所有本地数据。此操作不可恢复，请提前导出记忆文件备份。
        </p>

        <h3 style={{ marginBottom: 8 }}>联系我们</h3>
        <p>
          如有隐私相关问题，请通过 GitHub Issues 反馈。
        </p>
      </div>
    </div>
  );
}
