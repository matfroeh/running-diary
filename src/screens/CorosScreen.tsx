import { useState } from "react";
import { useNavigate } from "react-router";
import { Header } from "../components/Header";
import { tauriHttp } from "../coros/http";
import { cancelConnect, connect, disconnect, getLogin } from "../coros/login";
import { DeleteButton } from "../components/DeleteButton";

export function CorosScreen() {
  const navigate = useNavigate();
  const [isConnected, setIsConnected] = useState(getLogin() !== null);
  const [isWaiting, setIsWaiting] = useState(false);
  const [message, setMessage] = useState("");

  const handleConnect = async () => {
    setIsWaiting(true);
    setMessage("");
    try {
      await connect(tauriHttp);
      setIsConnected(true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setIsWaiting(false);
    }
  };

  const handleDisconnect = () => {
    disconnect();
    setIsConnected(false);
    setMessage("Disconnected on this device. You can also remove the access in your COROS account.");
  };

  return (
    <main>
      <Header title="COROS" />
      {message && <p className="message">{message}</p>}
      <section className="block">
        {isConnected ? (
          <>
            <h2>Connected</h2>
            <p>"+ Add run" → "Get from COROS" adds all runs since the last one, with intervals and title.</p>
            <button className="primary" onClick={() => navigate("/week", { state: { sync: true } })}>Get new runs</button>
            <DeleteButton label="Disconnect" onDelete={handleDisconnect} />
          </>
        ) : isWaiting ? (
          <>
            <h2>Waiting for the login…</h2>
            <p>Log in on the COROS page in your browser. Then come back here.</p>
            <button onClick={cancelConnect}>Cancel</button>
          </>
        ) : (
          <>
            <h2>Not connected</h2>
            <p>
              The app reads your runs directly from COROS. You log in on the page of COROS, so the app never sees your
              password. It only reads and changes nothing in your account.
            </p>
            <button className="primary" onClick={handleConnect}>Connect</button>
          </>
        )}
      </section>
    </main>
  );
}
