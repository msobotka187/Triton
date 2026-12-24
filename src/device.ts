/** Whether this is a tablet or a phone. A computer with a touchscreen is neither. An iPad says it is a Mac, but no Mac can be touched. */
export const isHandheld = ({ userAgent, maxTouchPoints }: { userAgent: string; maxTouchPoints: number } = navigator): boolean =>
  /Android|iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
