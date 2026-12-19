chrome.action.onClicked.addListener(async () => {
  const width = 390;
  const height = 260;

  await chrome.windows.create({
    url: "window.html",
    type: "popup",
    width,
    height
  });
});