// In place of src/my-themes.js: nobody has themes of their own in the trial.
export const isMyTheme = () => false;
export const resolveTheme = async (theme) => ({ theme, look: null });
