import type { Locale } from "@reactive-resume/utils/locale";

export const alternateResumeLocale = (locale: string): Locale => (locale.startsWith("zh-") ? "en-US" : "zh-CN");
