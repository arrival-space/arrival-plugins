/// <reference path="../types/arrival.d.ts" />
/**
 * Agent Chat - a chat window of your own for the Space Agent.
 *
 * People who can edit the Space tell it what to build or change, and it happens in the Space; visitors
 * ask it about the Space. Restyle it, put it on a wall, give it a character: the agent is the same.
 *
 * Features demonstrated:
 * - ArrivalSpace.agent.ask: a request with live progress, its answer, and the questions it may ask back
 * - stopping a request with an AbortSignal
 * - ArrivalSpace.agent.requestAccess: asking for the permission on a click, before the first request
 *
 * A request runs as the person who sends it, on their own AI usage. An editor is asked once per Space
 * whether vibes may use their agent. Requires ArrivalSpace.VERSION >= 1.51.0.
 */
export class AgentChat extends ArrivalScript {
    static scriptName = "Agent Chat";

    title = "Build with me";
    hint = "What should we build?";
    accent = "#2f7d4f";

    static properties = {
        title: { title: "Title" },
        hint: { title: "Hint in the field" },
        accent: { title: "Colour" },
    };

    _stop = null;

    initialize() {
        const panel = (this._panel = this.createUI("div", {
            style: {
                position: "fixed", left: "16px", bottom: "calc(16px + var(--safe-bottom, 0px))", width: "min(320px, 80vw)",
                display: "flex", flexDirection: "column", gap: "8px", padding: "12px", borderRadius: "16px",
                background: "rgba(16, 20, 28, 0.88)", color: "#fff", font: "14px system-ui, sans-serif",
            },
        }));
        const add = (parent, tag, style, text = "") => {
            const element = document.createElement(tag);
            Object.assign(element.style, style);
            element.textContent = text;
            parent.append(element);
            return element;
        };
        this._heading = add(panel, "strong", { fontSize: "15px" }, this.title);
        this._log = add(panel, "div", { display: "flex", flexDirection: "column", gap: "6px", maxHeight: "40vh", overflowY: "auto" });
        const form = add(panel, "form", { display: "flex", gap: "6px", margin: "0" });
        this._field = add(form, "input", {
            flex: "1", minWidth: "0", padding: "9px 12px", borderRadius: "10px", border: "none",
            background: "rgba(255, 255, 255, 0.12)", color: "#fff", font: "inherit", outline: "none",
        });
        this._field.placeholder = this.hint;
        this._button = add(form, "button", {
            padding: "9px 14px", borderRadius: "10px", border: "none", color: "#fff", background: this.accent, font: "inherit", cursor: "pointer",
        }, "Send");
        this._field.addEventListener("focus", () => this.lockInput());
        this._field.addEventListener("blur", () => this.unlockInput());
        this._field.addEventListener("keydown", (e) => e.stopPropagation());
        form.addEventListener("submit", (e) => {
            e.preventDefault();
            if (this._stop) this._stop.abort();
            else void this._send(this._field.value.trim());
        });
    }

    _line(text, mine = false) {
        const line = document.createElement("div");
        Object.assign(line.style, {
            alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "90%", padding: "7px 10px", borderRadius: "10px",
            whiteSpace: "pre-wrap", overflowWrap: "anywhere", background: mine ? this.accent : "rgba(255, 255, 255, 0.1)",
        });
        line.textContent = text;
        this._log.append(line);
        this._log.scrollTop = this._log.scrollHeight;
        return line;
    }

    async _send(text) {
        if (!text) return;
        this._field.value = "";
        this._line(text, true);
        const reply = this._line("...");
        this._stop = new AbortController();
        this._button.textContent = "Stop";

        const result = await ArrivalSpace.agent.ask(text, {
            signal: this._stop.signal,
            onProgress: (step) => { reply.textContent = `${step} ...`; },
        });

        this._stop = null;
        if (this._gone) return;
        this._button.textContent = "Send";
        reply.textContent = result.answer ?? result.error;
        // it needs to know something: the answer is simply the next request
        for (const { question, options } of result.questions ?? []) {
            this._line(options?.length ? `${question}\n(${options.join(" / ")})` : question);
        }
        this._log.scrollTop = this._log.scrollHeight;
    }

    onPropertyChanged(name) {
        if (name === "title") this._heading.textContent = this.title;
        if (name === "hint") this._field.placeholder = this.hint;
        if (name === "accent") this._button.style.background = this.accent;
    }

    destroy() {
        this._gone = true;
        this._stop?.abort();
        this.unlockInput();
        this.removeUI();
    }
}
