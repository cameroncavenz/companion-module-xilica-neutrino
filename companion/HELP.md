# Xilica Neutrino DSP

Controls **Xilica Neutrino** DSP processors (A1616-N, A1616-ND, A88-N, A88-ND) via the Xilica TCP API on port **10007**.

## Setup

1. Enter the device IP address and port (default `10007`).
2. Leave password blank unless you set one in Xilica Designer.
3. In **Control Objects to Track**, enter the names you created in Xilica Designer (comma-separated), e.g. `ch1_vol,ch2_vol,ch1_mute`.

## Xilica Designer

Before using this module, you must name each parameter in Xilica Designer:

- Double-click a DSP module → Ctrl-click the parameter → right-click → **"Create third party control object name"**
- These names are what you type into every action and feedback field in Companion.

## Actions

- **Set Channel Volume** — set a fader/gain to a specific dB value
- **Set Value** — set any control object (number, TRUE/FALSE, or string)
- **Increment / Decrement Value** — nudge a value up or down
- **Toggle** — flip a boolean (mute on/off)
- **Mute On / Mute Off** — force explicit mute state
- **Recall Preset** — by number or by name
- **Get / Refresh Value** — poll the current value
- **Send Raw Command** — send any Xilica API command

## Feedbacks

- **Mute Active** — button turns red when mute is TRUE
- **Control Object Value Check** — match any control object to any value

## Variables

For each tracked control object (e.g. `ch1_vol`), a variable is created:
`$(xilica-neutrino:value_ch1_vol)`
