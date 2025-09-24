const socket = io();

const messageForm = document.getElementById("message-form");
const messageInput = document.getElementById("message-input");
const messages = document.getElementById("messages");

function displayMessage(role, message) {
    const div = document.createElement("div");
    div.className = `message ${role === "user" ? "user-message" : "assistant-message"}`;

    const header = document.createElement("div");
    header.className = "message-header";
    header.textContent = role === "user" ? "You" : "Assistant";

    const content = document.createElement("div");
    content.className = "message-content";

    // Process message for markdown-like formatting
    let processedMessage = message;

    // Convert code blocks
    processedMessage = processedMessage.replace(/```(\w+)?\n([\s\S]*?)```/g, (match, language, code) => {
        return `<pre><code class="language-${language || 'text'}">${escapeHtml(code.trim())}</code></pre>`;
    });

    // Convert inline code
    processedMessage = processedMessage.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');

    // Convert line breaks
    processedMessage = processedMessage.replace(/\n/g, '<br>');

    content.innerHTML = processedMessage;

    div.appendChild(header);
    div.appendChild(content);
    messages.appendChild(div);
    messages.scrollTop = messages.scrollHeight;
}

function escapeHtml(text) {
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, (m) => map[m]);
}

messageForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const message = messageInput.value;
    displayMessage("user", message); // Display user's message in the chat
    messageInput.value = "";

    socket.emit("sendMessage", message, (error) => {

        if (error) {
            return alert(error);
        }
        messageInput.value = "";
        messageInput.focus();
    });
});

socket.on("message", (message) => {
    displayMessage("assistant", message); // Display assistant's message in the chat
});