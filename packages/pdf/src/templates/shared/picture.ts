import type { ResumeData } from "@reactive-resume/schema/resume/data";

export const hasTemplatePicture = (picture: ResumeData["picture"]) => !picture.hidden && picture.url.trim() !== "";

export const getTemplatePictureHeight = (picture: ResumeData["picture"]) => picture.size / picture.aspectRatio;
