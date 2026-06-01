const { InstanceBase, InstanceStatus, runEntrypoint } = require('@companion-module/base')
const net = require('net')

class XilicaNeutrinoInstance extends InstanceBase {
	constructor(internal) {
		super(internal)
		this.socket = null
		this.keepaliveTimer = null
		this.pollTimer = null
		this.reconnectTimer = null
		this.receiveBuffer = ''
		this.controlValues = {}
		this.isAuthenticated = false
		this.isConnected = false
		this.config = {}
	}

	async init(config) {
		this.config = config
		this.updateStatus(InstanceStatus.Disconnected)
		this.initVariables()
		this.initActions()
		this.initFeedbacks()
		this.connect()
	}

	async destroy() {
		this.cleanup()
	}

	async configUpdated(config) {
		this.config = config
		this.cleanup()
		this.initVariables()
		this.initActions()
		this.initFeedbacks()
		this.connect()
	}

	getConfigFields() {
		return [
			{
				type: 'textinput',
				id: 'host',
				label: 'Device IP Address',
				width: 8,
				default: '192.168.1.100',
			},
			{
				type: 'number',
				id: 'port',
				label: 'TCP Port',
				width: 4,
				default: 10007,
				min: 1,
				max: 65535,
			},
			{
				type: 'textinput',
				id: 'password',
				label: 'Password (leave blank if none)',
				width: 6,
				default: '',
			},
			{
				type: 'number',
				id: 'keepalive_interval',
				label: 'Keep-Alive Interval (ms)',
				width: 4,
				default: 30000,
				min: 5000,
				max: 55000,
			},
			{
				type: 'textinput',
				id: 'control_objects',
				label: 'Control Objects to Track (comma-separated)',
				width: 12,
				default: '',
				tooltip: 'e.g. ch1_vol,ch2_vol,ch1_mute — names from Xilica Designer',
			},
		]
	}

	// ── TCP ──────────────────────────────────────────────────────────
	connect() {
		if (!this.config.host) {
			this.updateStatus(InstanceStatus.BadConfig, 'No host configured')
			return
		}

		this.updateStatus(InstanceStatus.Connecting)
		this.socket = new net.Socket()

		this.socket.on('connect', () => {
			this.isConnected = true
			this.log('info', `Connected to ${this.config.host}:${this.config.port || 10007}`)
			this.updateStatus(InstanceStatus.Ok)

			if (this.config.password && this.config.password.trim() !== '') {
				this.sendRaw(`LOGIN "${this.config.password}"`)
			} else {
				this.isAuthenticated = true
				this.onAuthenticated()
			}

			this.keepaliveTimer = setInterval(() => {
				this.sendRaw('KEEPALIVE')
			}, this.config.keepalive_interval || 30000)
		})

		this.socket.on('data', (data) => {
			this.receiveBuffer += data.toString()
			this.processBuffer()
		})

		this.socket.on('error', (err) => {
			this.log('error', `Socket error: ${err.message}`)
			this.updateStatus(InstanceStatus.ConnectionFailure, err.message)
		})

		this.socket.on('close', () => {
			this.isConnected = false
			this.isAuthenticated = false
			this.log('warn', 'Disconnected. Reconnecting in 5s...')
			this.updateStatus(InstanceStatus.Disconnected)
			this.stopTimers()
			this.reconnectTimer = setTimeout(() => this.connect(), 5000)
		})

		this.socket.connect(this.config.port || 10007, this.config.host)
	}

	cleanup() {
		this.stopTimers()
		if (this.socket) {
			this.socket.removeAllListeners()
			this.socket.destroy()
			this.socket = null
		}
		this.isConnected = false
		this.isAuthenticated = false
		this.receiveBuffer = ''
	}

	stopTimers() {
		if (this.keepaliveTimer) { clearInterval(this.keepaliveTimer); this.keepaliveTimer = null }
		if (this.pollTimer)      { clearInterval(this.pollTimer);      this.pollTimer = null }
		if (this.reconnectTimer) { clearTimeout(this.reconnectTimer);  this.reconnectTimer = null }
	}

	onAuthenticated() {
		this.isAuthenticated = true
		this.log('info', 'Ready')
		const objects = this.getTrackedObjects()
		for (const obj of objects) {
			this.sendRaw(`SUBSCRIBE ${obj}`)
			this.sendRaw(`GET ${obj}`)
		}
		if (objects.length > 0) {
			this.pollTimer = setInterval(() => {
				for (const obj of objects) this.sendRaw(`GET ${obj}`)
			}, 10000)
		}
	}

	sendRaw(cmd) {
		if (!this.socket || !this.isConnected) return
		this.socket.write(cmd + '\r')
	}

	processBuffer() {
		let idx
		while ((idx = this.receiveBuffer.indexOf('\r')) !== -1) {
			const line = this.receiveBuffer.substring(0, idx).trim()
			this.receiveBuffer = this.receiveBuffer.substring(idx + 1)
			if (line) this.handleLine(line)
		}
	}

	handleLine(line) {
		this.log('debug', `RX: ${line}`)

		if (line === 'OK') {
			if (!this.isAuthenticated) {
				this.isAuthenticated = true
				this.onAuthenticated()
			}
			return
		}

		if (line.startsWith('ERROR=')) {
			this.log('warn', `Device error: ${line}`)
			return
		}

		// subscription (#OBJ=VAL) or GET response (OBJ=VAL)
		const raw = line.startsWith('#') ? line.slice(1) : line
		const eq = raw.indexOf('=')
		if (eq !== -1) {
			const name = raw.substring(0, eq)
			const value = raw.substring(eq + 1)
			this.controlValues[name] = value
			const varId = 'value_' + this.sanitize(name)
			this.setVariableValues({ [varId]: value })
			this.checkFeedbacks('control_object_value', 'mute_active')
		}
	}

	getTrackedObjects() {
		if (!this.config.control_objects) return []
		return this.config.control_objects.split(',').map(s => s.trim()).filter(Boolean)
	}

	sanitize(name) {
		return name.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase()
	}

	// ── Variables ─────────────────────────────────────────────────────
	initVariables() {
		const defs = []
		for (const obj of this.getTrackedObjects()) {
			defs.push({ variableId: 'value_' + this.sanitize(obj), name: `Value: ${obj}` })
		}
		this.setVariableDefinitions(defs)
	}

	// ── Actions ───────────────────────────────────────────────────────
	initActions() {
		this.setActionDefinitions({
			set_channel_volume: {
				name: 'Set Channel Volume',
				options: [
					{ type: 'textinput', id: 'control_object', label: 'Control Object Name', default: 'ch1_vol' },
					{ type: 'number', id: 'volume_db', label: 'Volume (dB)', default: 0, min: -80, max: 12, step: 0.5 },
				],
				callback: async (action) => {
					const obj = String(action.options.control_object).trim()
					if (obj) this.sendRaw(`SET ${obj} ${action.options.volume_db}`)
				},
			},

			set_value: {
				name: 'Set Value',
				options: [
					{ type: 'textinput', id: 'control_object', label: 'Control Object Name', default: '' },
					{ type: 'textinput', id: 'value', label: 'Value', default: '0', useVariables: true },
				],
				callback: async (action) => {
					const obj = String(action.options.control_object).trim()
					const val = String(await this.parseVariablesInString(String(action.options.value))).trim()
					if (obj) this.sendRaw(`SET ${obj} ${val}`)
				},
			},

			increment_value: {
				name: 'Increment Value',
				options: [
					{ type: 'textinput', id: 'control_object', label: 'Control Object Name', default: '' },
					{ type: 'number', id: 'step', label: 'Step (dB)', default: 1, min: 0.1, max: 20, step: 0.1 },
				],
				callback: async (action) => {
					const obj = String(action.options.control_object).trim()
					if (obj) this.sendRaw(`INC ${obj} ${action.options.step}`)
				},
			},

			decrement_value: {
				name: 'Decrement Value',
				options: [
					{ type: 'textinput', id: 'control_object', label: 'Control Object Name', default: '' },
					{ type: 'number', id: 'step', label: 'Step (dB)', default: 1, min: 0.1, max: 20, step: 0.1 },
				],
				callback: async (action) => {
					const obj = String(action.options.control_object).trim()
					if (obj) this.sendRaw(`DEC ${obj} ${action.options.step}`)
				},
			},

			toggle: {
				name: 'Toggle (Mute)',
				options: [
					{ type: 'textinput', id: 'control_object', label: 'Control Object Name', default: '' },
				],
				callback: async (action) => {
					const obj = String(action.options.control_object).trim()
					if (obj) this.sendRaw(`TOGGLE ${obj}`)
				},
			},

			mute_on: {
				name: 'Mute On',
				options: [
					{ type: 'textinput', id: 'control_object', label: 'Mute Control Object', default: '' },
				],
				callback: async (action) => {
					const obj = String(action.options.control_object).trim()
					if (obj) this.sendRaw(`SET ${obj} TRUE`)
				},
			},

			mute_off: {
				name: 'Mute Off',
				options: [
					{ type: 'textinput', id: 'control_object', label: 'Mute Control Object', default: '' },
				],
				callback: async (action) => {
					const obj = String(action.options.control_object).trim()
					if (obj) this.sendRaw(`SET ${obj} FALSE`)
				},
			},

			recall_preset: {
				name: 'Recall Preset',
				options: [
					{
						type: 'dropdown', id: 'preset_type', label: 'By', default: 'number',
						choices: [{ id: 'number', label: 'Number' }, { id: 'name', label: 'Name' }],
					},
					{ type: 'number', id: 'preset_number', label: 'Preset Number', default: 1, min: 1, max: 999,
					  isVisible: (o) => o.preset_type === 'number' },
					{ type: 'textinput', id: 'preset_name', label: 'Preset Name', default: '',
					  isVisible: (o) => o.preset_type === 'name' },
				],
				callback: async (action) => {
					if (action.options.preset_type === 'number') {
						this.sendRaw(`PRESET ${action.options.preset_number}`)
					} else {
						const n = String(action.options.preset_name).trim()
						if (n) this.sendRaw(`PRESET "${n}"`)
					}
				},
			},

			raw_command: {
				name: 'Send Raw Command',
				options: [
					{ type: 'textinput', id: 'command', label: 'Command', default: '', useVariables: true },
				],
				callback: async (action) => {
					const cmd = String(await this.parseVariablesInString(String(action.options.command))).trim()
					if (cmd) this.sendRaw(cmd)
				},
			},
		})
	}

	// ── Feedbacks ─────────────────────────────────────────────────────
	initFeedbacks() {
		this.setFeedbackDefinitions({
			mute_active: {
				type: 'boolean',
				name: 'Mute Active',
				defaultStyle: { bgcolor: 0xcc0000, color: 0xffffff },
				options: [
					{ type: 'textinput', id: 'control_object', label: 'Mute Control Object', default: '' },
				],
				callback: (feedback) => {
					const obj = String(feedback.options.control_object).trim()
					return this.controlValues[obj] === 'TRUE'
				},
			},

			control_object_value: {
				type: 'boolean',
				name: 'Control Object Value Match',
				defaultStyle: { bgcolor: 0x00aa00, color: 0xffffff },
				options: [
					{ type: 'textinput', id: 'control_object', label: 'Control Object Name', default: '' },
					{ type: 'textinput', id: 'expected_value', label: 'Expected Value', default: 'TRUE' },
				],
				callback: (feedback) => {
					const obj = String(feedback.options.control_object).trim()
					const exp = String(feedback.options.expected_value).trim()
					return (this.controlValues[obj] || '').trim() === exp
				},
			},
		})
	}
}

runEntrypoint(XilicaNeutrinoInstance, [])
