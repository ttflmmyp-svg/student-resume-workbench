import type { ResumeData } from "@reactive-resume/schema/resume/data";

/** A visible photo slot remains on the page even before an image is uploaded. */
export const hasTemplatePicture = (picture: ResumeData["picture"]) => !picture.hidden;

export const getTemplatePictureHeight = (picture: ResumeData["picture"]) => picture.size / picture.aspectRatio;
