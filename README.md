# companion-module-xilica-neutrino

Bitfocus Companion module for **Xilica Neutrino** DSP processors, including the **A1616-N** and **A1616-ND** (Dante + AES/EBU).

Communicates over the Xilica TCP API on port **10007** using ASCII commands (SET, GET, INC, DEC, TOGGLE, PRESET, etc.).

---

## Supported Devices

| Model | Notes |
|-------|-------|
| Neutrino A1616-N | Analogue + network |
| Neutrino A1616-ND | Analogue + Dante + AES/EBU |
| Neutrino A88-N | 8-channel analogue |
| Neutrino A88-ND | 8-channel Dante |

---

## Installation

### From source (development)

```bash
npm install
npm run build
```

Then in Companion, go to **Settings → Developer mode** and load the module folder.

---

## Configuration

| Setting | Description |
|---------|-------------|
| **Device IP Address** | IP of your Neutrino on the network |
| **TCP Port** | Default `10007` — do not change unless needed |
| **Password** | Leave blank if no password is set in Xilica Designer |
| **Keep-Alive Interval (ms)** | Must be <60,000 ms. Default 30,000 ms |
| **Control Objects to Track** | Comma-separated list of control object names to poll and expose as variables (e.g. `ch1_vol,ch2_vol,ch1_mute`) |

---

## Setting Up Control Objects in Xilica Designer

Before you can control parameters via third-party control, you must name them in Xilica Designer:

1. Open your project in **Xilica Designer** and go online with the device.
2. Double-click the DSP module you want to control (e.g. a Gain block or Fader).
3. Hold **Ctrl** and click the parameter you want (e.g. the gain slider).
4. Right-click → **"Create third party control object name"**.
5. Enter a short, unique name with no spaces (e.g. `ch1_vol`, `ch2_mute`).
6. Go to **Project → Device third party control elements** to review all names.

These names are what you type into the **Control Object Name** fields in Companion actions.

---

## Actions

| Action | Description |
|--------|-------------|
| **Set Channel Volume** | Set a named fader/gain control object to a specific dB level |
| **Set Value** | Set any control object to a value (number, TRUE/FALSE, or string) |
| **Increment Value** | Increase a control object by a step amount |
| **Decrement Value** | Decrease a control object by a step amount |
| **Toggle** | Flip a boolean control object (e.g. mute) |
| **Mute On** | Force a mute object to TRUE |
| **Mute Off** | Force a mute object to FALSE |
| **Recall Preset** | Recall a preset by number or name |
| **Get / Refresh Value** | Manually request the current value of a control object |
| **Send Raw Command** | Send any raw Xilica API command string |

---

## Feedbacks

| Feedback | Description |
|----------|-------------|
| **Mute Active** | Button turns red when a mute control object is `TRUE` |
| **Control Object Value Check** | Button changes style when a control object equals a specified value |

---

## Variables

For every control object listed in **Control Objects to Track**, a variable is created:

```
$(xilica-neutrino:value_<sanitized_name>)
```

For example, a control object named `ch1_vol` becomes:

```
$(xilica-neutrino:value_ch1_vol)
```

---

## Protocol Notes

- The Xilica API uses TCP port **10007** with ASCII commands terminated by a carriage-return (`\r`).
- A **KEEPALIVE** command must be sent at least every 60 seconds, or the device disconnects all sessions and subscriptions.
- On reconnect, all subscriptions are automatically re-established.
- **SUBSCRIBE** is used to get push notifications when a value changes.
- Control object names are **case-sensitive** and must exactly match what was set in Xilica Designer.

---

## Example Button Setup

**Button: "CH1 -10 dB"**
- Action: *Set Channel Volume*
- Control Object Name: `ch1_vol`
- Volume (dB): `-10`

**Button: "Mute CH1"**
- Action: *Toggle*
- Control Object Name: `ch1_mute`
- Feedback: *Mute Active*, control object `ch1_mute` → turns red when muted

---

## License

MIT
