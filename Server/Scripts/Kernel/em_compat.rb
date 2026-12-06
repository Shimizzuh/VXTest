# encoding: UTF-8
#==============================================================================
# ** EventMachine Cross-Platform / Windows Pure-Ruby Reactor Compatibility
#------------------------------------------------------------------------------
#  Corrige bugs conhecidos do pure_ruby reactor do EventMachine 1.2.7 no Ruby
#  2.6+ Windows (x64-mingw32), especialmente o Socket.for_fd(fileno) sem
#  autoclose=false que fechava o socket do servidor durante o Garbage Collection!
#==============================================================================

STDOUT.sync = true
STDERR.sync = true

begin
  require 'rubyeventmachine'
  require 'eventmachine'
rescue LoadError
  require 'em/pure_ruby'
  require 'eventmachine'
end

if defined?(EventMachine::Reactor)
  module EventMachine
    def self.safe_close_io(io_obj)
      return unless io_obj
      io_obj.close unless io_obj.closed?
    rescue SystemCallError, IOError
    end

    def self.safe_closed_io?(io_obj)
      return true unless io_obj
      io_obj.closed?
    rescue SystemCallError, IOError
      true
    end

    class Selectable
      def initialize(io)
        @io = io
        @uuid = UuidGenerator.generate
        @is_server = false
        @last_activity = Reactor.instance.current_loop_time

        if defined?(Fcntl::F_GETFL)
          begin
            m = @io.fcntl(Fcntl::F_GETFL, 0)
            @io.fcntl(Fcntl::F_SETFL, Fcntl::O_NONBLOCK | m)
          rescue SystemCallError, IOError
          end
        end
        # IMPORTANTE (Windows Ruby 2.6+): NÃO chamar Socket.for_fd(@io.fileno)
        # sem autoclose=false, pois quando o GC coleta o wrapper temporário `s`,
        # o descritor nativo do socket (incluindo a porta 5000!) era fechado!
        # Em Ruby 2.6+, read_nonblock / write_nonblock / accept_nonblock já
        # operam nativamente em modo não-bloqueante no próprio @io.

        @close_scheduled = false
        @close_requested = false

        se = self
        @io.instance_eval { @my_selectable = se }
        Reactor.instance.add_selectable(@io)
      end
    end

    class LoopbreakReader < Selectable
      def eventable_read
        begin
          if io.respond_to?(:recvfrom_nonblock)
            io.recvfrom_nonblock(128)
          else
            io.sysread(128)
          end
        rescue SystemCallError, IOError
        end
        EventMachine.event_callback('', LoopbreakSignalled, '')
      end
    end

    class EvmaTCPServer < Selectable
      def eventable_read
        10.times do
          begin
            descriptor, _peername = io.accept_nonblock
            sd = EvmaTCPClient.new(descriptor)
            sd.is_server = true
            EventMachine.event_callback(uuid, ConnectionAccepted, sd.uuid)
          rescue Errno::EWOULDBLOCK, Errno::EAGAIN
            break
          rescue Errno::ECONNRESET, Errno::ECONNABORTED, SystemCallError, IOError
            next
          end
        end
      end
    end

    class EvmaTCPClient < StreamObject
      def get_peername
        io.getpeername
      rescue SystemCallError, IOError
        Socket.pack_sockaddr_in(0, '127.0.0.1')
      end
    end

    class Reactor
      def run
        raise Error.new('already running') if @running
        @running = true
        begin
          open_loopbreaker
          loop do
            @current_loop_time = Time.now
            break if @stop_scheduled
            run_timers
            break if @stop_scheduled
            crank_selectables
            break if @stop_scheduled
            run_heartbeats
          end
        ensure
          close_loopbreaker rescue nil
          @selectables.each { |_k, io_obj| EventMachine.safe_close_io(io_obj) }
          @selectables.clear
          @running = false
        end
      end

      def crank_selectables
        @selectables.delete_if do |_k, io_obj|
          if io_obj.close_scheduled? || EventMachine.safe_closed_io?(io_obj)
            EventMachine.safe_close_io(io_obj)
            begin
              EventMachine.event_callback(io_obj.uuid, ConnectionUnbound, nil)
            rescue ConnectionNotBound
            end
            true
          end
        end

        readers = @selectables.values.select { |s| !EventMachine.safe_closed_io?(s) && s.select_for_reading? }
        writers = @selectables.values.select { |s| !EventMachine.safe_closed_io?(s) && s.select_for_writing? }

        s = begin
          IO.select(readers, writers, nil, @timer_quantum)
        rescue Errno::EBADF, IOError, SystemCallError
          @selectables.delete_if { |_k, sel| EventMachine.safe_closed_io?(sel) }
          nil
        end

        s && s[1] && s[1].each { |w| w.eventable_write unless EventMachine.safe_closed_io?(w) }
        s && s[0] && s[0].each { |r| r.eventable_read unless EventMachine.safe_closed_io?(r) }

        @selectables.delete_if do |_k, io_obj|
          if io_obj.close_scheduled? || EventMachine.safe_closed_io?(io_obj)
            EventMachine.safe_close_io(io_obj)
            begin
              EventMachine.event_callback(io_obj.uuid, ConnectionUnbound, nil)
            rescue ConnectionNotBound
            end
            true
          end
        end
      end
    end

    class StreamObject < Selectable
      def eventable_read
        @last_activity = Reactor.instance.current_loop_time
        begin
          10.times do
            data = io.read_nonblock(4096)
            EventMachine.event_callback(uuid, ConnectionData, data)
          end
        rescue Errno::EAGAIN, Errno::EWOULDBLOCK, SSLConnectionWaitReadable
          # aguarda próximo tick de leitura
        rescue EOFError, SystemCallError, IOError, OpenSSL::SSL::SSLError
          @close_scheduled = true
          EventMachine.event_callback(uuid, ConnectionUnbound, nil)
        end
      end

      def eventable_write
        @last_activity = Reactor.instance.current_loop_time
        while (data = @outbound_q.shift)
          begin
            data = data.to_s
            w = io.write_nonblock(data)
            if w < data.bytesize
              @outbound_q.unshift(data.byteslice(w..-1))
              break
            end
          rescue Errno::EAGAIN, Errno::EWOULDBLOCK, SSLConnectionWaitReadable, SSLConnectionWaitWritable
            @outbound_q.unshift(data)
            break
          rescue EOFError, SystemCallError, IOError, OpenSSL::SSL::SSLError
            @close_scheduled = true
            @outbound_q.clear
          end
        end
      end
    end
  end
end
