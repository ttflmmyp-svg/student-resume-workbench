// 浏览器原生普通话听写（Web Speech API）。自包含封装，不依赖 career 模块，
// 这样 career 里 recorder.ts 的改动不会影响这里，也完全不碰别人的文件。

type RecognitionResult = ArrayLike<{ transcript: string }> & { isFinal: boolean };

type Recognition = {
	lang: string;
	continuous: boolean;
	interimResults: boolean;
	onresult: ((event: { results: ArrayLike<RecognitionResult> }) => void) | null;
	onerror: ((event: { error: string }) => void) | null;
	onend: (() => void) | null;
	start: () => void;
	stop: () => void;
	abort: () => void;
};
type RecognitionConstructor = new () => Recognition;

const recognition = () => {
	const scope = globalThis as {
		SpeechRecognition?: RecognitionConstructor;
		webkitSpeechRecognition?: RecognitionConstructor;
	};
	return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
};

/** Chrome、Edge、Safari 支持听写；Firefox 不支持。 */
export const canDictate = () => Boolean(recognition());

type DictateOptions = {
	lang: string;
	/** 已识别的「累计全量」文字。注意：不是本次新增的增量。 */
	onText: (text: string) => void;
	/** 听写正常结束时交出的最终「累计全量」文字。 */
	onStop: (text: string) => void;
	/** 浏览器给的原因："not-allowed"、"no-speech"、"network"、"audio-capture"… */
	onError: (error: string) => void;
};

/**
 * 开始浏览器原生听写，返回 `{ stop, cancel }`。
 *
 * 关键约定：Web Speech API 的 `onresult` 每次回调给的都是「从开始到现在的累计全量文本」，
 * 而不是本轮的增量。所以调用方写入缓冲区时必须**整体赋值**（`setText(text)`），
 * **绝不能 `+=` 追加**，否则每识别一个字就会把前面的所有字再重复一遍。`onStop` 同理。
 *
 * 音频由浏览器交给它的识别服务（Chrome 走 Google），本应用不录制、不上传、不保存录音。
 * `stop` 正常结束并交出文字；`cancel` 丢弃本次结果。
 */
export function dictate({ lang, onText, onStop, onError }: DictateOptions) {
	const Recognition = recognition();
	if (!Recognition) throw new Error("Dictation is unavailable.");
	const session = new Recognition();
	session.lang = lang;
	session.continuous = true;
	session.interimResults = true;
	let text = "";
	let ended = false;
	session.onresult = (event) => {
		text = Array.from(event.results, (result) => result[0]?.transcript ?? "")
			.join(" ")
			.replace(/\s+/g, " ")
			.trim();
		onText(text);
	};
	session.onerror = (event) => {
		if (event.error === "aborted") return;
		ended = true;
		onError(event.error);
	};
	session.onend = () => {
		if (ended) return;
		ended = true;
		onStop(text);
	};
	session.start();
	return {
		stop: () => session.stop(),
		cancel: () => {
			ended = true;
			session.abort();
		},
	};
}
