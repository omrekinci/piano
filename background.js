chrome.action.onClicked.addListener(async () => {
  const width = 460;
  const height = 320;

  await chrome.windows.create({
    url: "window.html",
    type: "popup",
    width,
    height
  });
});