#==============================================================================
# ** Game_Enemy
#------------------------------------------------------------------------------
#  Este script lida com a batalha dos inimigos.
#------------------------------------------------------------------------------
#  Autor: Valentine (Com Sistema AoE e Linha Reta em Tiles)
#==============================================================================

module Game_Enemy

  CONDITIONS_MET_TABLE = {
    2 => :conditions_met_hp?,
    3 => :conditions_met_mp?,
    4 => :conditions_met_state?,
    5 => :conditions_met_level?,
    6 => :conditions_met_switch?,
  }

  #LM² - Bônus de atributo por level acima do mínimo (0.10 = +10% por level)
  # Ordem dos ids: 0 MHP, 1 MMP, 2 ATK, 3 DEF, 4 MAT, 5 MDF, 6 AGI, 7 LUK
  # Os números são só um exemplo, ajuste ao balanceamento
  ENEMY_LEVEL_BONUS = { 0 => 0.10, 2 => 0.05, 3 => 0.05, 4 => 0.05, 5 => 0.05 }
  #LM² - Bônus de recompensa por level acima do mínimo (0.10 = +10% por level)
  # Os números são só um exemplo, ajuste ao balanceamento
  ENEMY_LEVEL_REWARD = { :exp => 0.10, :gold => 0.10 }

  def update_enemy
    update_st_bf_timers unless dead? #LM² 
    if in_battle?
      make_actions
    elsif dead? && Time.now > @revive_time
      revive
    end
  end
  
  #LM² - Level do inimigo
  def level_enabled?
    enemy? && $data_enemies[@enemy_id].max_level > 0
  end

  def min_enemy_level
    [$data_enemies[@enemy_id].min_level, 1].max
  end

  def max_enemy_level
    [$data_enemies[@enemy_id].max_level, min_enemy_level].max
  end

  def roll_level
    @enemy_level = level_enabled? ? min_enemy_level + rand(max_enemy_level - min_enemy_level + 1) : 0
  end

  # O level é sorteado na primeira vez em que é pedido
  def enemy_level
    roll_level if @enemy_level.nil?
    @enemy_level
  end

  # Toda a fórmula de força por level fica aqui
  def enemy_level_rate(param_id)
    return 1.0 unless level_enabled?
    bonus = ENEMY_LEVEL_BONUS[param_id] || 0.0
    1.0 + (enemy_level - min_enemy_level) * bonus
  end

  # Multiplicador de recompensa pelo level (type = :exp ou :gold)
  def reward_level_rate(type)
    return 1.0 unless level_enabled?
    1.0 + (enemy_level - min_enemy_level) * (ENEMY_LEVEL_REWARD[type] || 0.0)
  end

  def revive
    roll_level #LM² - Level do inimigo
    @hp = mhp
    @mp = mmp
    $network.send_enemy_revive(self)
    change_position unless @move_type == Enums::Move::FIXED
  end

  def die
    @revive_time = Time.now + $data_enemies[@enemy_id].revive_time
    clear_target_players(Enums::Target::ENEMY)
    clear_states
    clear_buffs
    treasure
    disable
    # Limpa o alvo após este ganhar experiência e ouro
    clear_target
  end

  def treasure
    exp_rate = reward_level_rate(:exp) #LM²
    gold_rate = reward_level_rate(:gold) #LM²
    if $network.clients[@target.id].in_party?
      # Não converte em inteiro aqui, pois o resultado provisório ainda será multiplicado pelo bônus VIP
      $network.clients[@target.id].party_share($data_enemies[@enemy_id].exp * EXP_BONUS * exp_rate, rand($data_enemies[@enemy_id].gold).to_i * GOLD_BONUS * gold_rate, @enemy_id)
    else
      # Converte eventual resultado decimal do bônus de experiência em inteiro
      $network.clients[@target.id].gain_exp(($data_enemies[@enemy_id].exp * EXP_BONUS * exp_rate * $network.clients[@target.id].vip_exp_bonus).to_i)
      # Amount será um número inteiro, ainda que o ouro seja 0 e em razão
      #disso o rand retorne um valor decimal
      $network.clients[@target.id].gain_gold((rand($data_enemies[@enemy_id].gold).to_i * GOLD_BONUS * gold_rate * $network.clients[@target.id].gold_rate * $network.clients[@target.id].vip_gold_bonus).to_i, false, true)
      $network.clients[@target.id].add_kills_count(@enemy_id)
    end
    drop_items
  end

    def drop_items
    $data_enemies[@enemy_id].drop_items.each do |drop|
      next if drop.kind == 0 || rand * drop.denominator > (DROP_BONUS + $network.clients[@target.id].drop_item_rate + $network.clients[@target.id].vip_drop_bonus - 2)
      break if $network.maps[@map_id].full_drops?
      $network.maps[@map_id].add_drop(drop.data_id, drop.kind, 1, @x, @y, $network.clients[@target.id].name, $network.clients[@target.id].party_id)
    end 
  end

  def disable
    $network.clients[@target.id].variables[$data_enemies[@enemy_id].disable_variable_id] += 1 if $data_enemies[@enemy_id].disable_variable_id > 0
    if $data_enemies[@enemy_id].disable_switch_id > Configs::MAX_PLAYER_SWITCHES
      $network.switches[$data_enemies[@enemy_id].disable_switch_id] = !$network.switches[$data_enemies[@enemy_id].disable_switch_id]
      # Possibilita que o inimigo reapareça ao ser ativado novamente
      $network.send_enemy_revive(self)
    elsif $data_enemies[@enemy_id].disable_switch_id > 0
      $network.clients[@target.id].switches[$data_enemies[@enemy_id].disable_switch_id] = !$network.clients[@target.id].switches[$data_enemies[@enemy_id].disable_switch_id]
    end
  end

  def change_position
    map = $network.maps[@map_id]
    return unless map
    if @region_id > 0 && @region_id <= MAX_REVIVE_REGIONS && !map.revive_regions[@region_id - 1].empty?
      regions = map.revive_regions[@region_id - 1]
      regions.size.times do
        spot = regions[rand(regions.size)]
        if [2, 4, 6, 8].all? { |d| map.passable?(spot.x, spot.y, d) } && map.events_xy(spot.x, spot.y).empty? && !collide_with_characters?(spot.x, spot.y)
          moveto(spot.x, spot.y)
          return
        end
      end
    else
      # Sorteia qualquer tile livre e passável do mapa inteiro sem eventos/portais
      map_data = map.instance_variable_get(:@map)
      return unless map_data
      w = map_data.width
      h = map_data.height
      50.times do
        x = rand(w)
        y = rand(h)
        next unless [2, 4, 6, 8].all? { |d| map.passable?(x, y, d) }
        next unless map.events_xy(x, y).empty?
        next if collide_with_characters?(x, y)
        moveto(x, y)
        return
      end
    end
  end

  def feature_objects
    states + [$data_enemies[@enemy_id]]
  end
  
  def make_actions
    return if restriction == 4 || @action_time > Time.now
    action_list = $data_enemies[@enemy_id].actions.select { |a| action_valid?(a) }
    unless action_list.empty?
      action = action_list[rand(action_list.size)]
      @action_time = Time.now + Configs::ATTACK_TIME
      action.skill_id == attack_skill_id ? attack_normal : use_item(action.skill_id)
    end
  end

  def action_valid?(action)
    action_conditions_met?(action) && usable?($data_skills[action.skill_id])
  end

  def action_conditions_met?(action)
    method_name = CONDITIONS_MET_TABLE[action.condition_type]
    method_name ? send(method_name, action.condition_param1, action.condition_param2) : true
  end

  def conditions_met_hp?(param1, param2)
    hp_rate >= param1 && hp_rate <= param2
  end

  def conditions_met_mp?(param1, param2)
    mp_rate >= param1 && mp_rate <= param2
  end

  def conditions_met_state?(param1, param2)
    state?(param1)
  end

  def conditions_met_level?(param1, param2)
    $network.clients[@target.id] && valid_target?($network.clients[@target.id]) && $network.clients[@target.id].level >= param1
  end

  def conditions_met_switch?(param1, param2)
    $network.clients[@target.id] && valid_target?($network.clients[@target.id]) && $network.clients[@target.id].switches[param1]
  end

  def attack_normal
    $network.clients.each do |client|
      next if !client&.in_game? || client.map_id != @map_id || !in_front?(client)
      ani_index = $data_enemies[@enemy_id].ani_index || @character_index
      client.item_apply(self, $data_skills[attack_skill_id], $data_skills[attack_skill_id].animation_id, ani_index)
      break
    end
  end
  
  def use_item(item_id)
    item = $data_skills[item_id]
    case item.scope
    when Enums::Item::SCOPE_ENEMY..Enums::Item::SCOPE_ALLIES_KNOCKED_OUT
      if item.line?
        item_attack_line(item)
      elsif item.aoe?
        item_attack_area(item)
      else
        item_attack_normal(item)
      end
    when Enums::Item::SCOPE_USER
      item_recover(item)
    end
  end

  def item_attack_normal(item)
    target = get_target
    # Se não tem alvo, o alvo é um evento, inimigo morto, ou inimigo vivo fora do alcance
    return if !target || !valid_target?(target) || !in_range?(target, item.range)
    x, y = max_passage(target)
    unless blocked_passage?(target, x, y)
      $network.send_add_projectile(self, x, y, target, Enums::Projectile::SKILL, item.id) if Configs::RANGE_SKILLS.has_key?(item.id)
      target.item_apply(self, item, item.animation_id, item.ani_index)
      self.mp -= item.mp_cost
    end
  end

  def item_attack_area(item)
    tiles = aoe_tiles(item.aoe)
    $network.clients.each do |client|
      next unless client&.in_game? && client.map_id == @map_id
      next unless tiles.any? { |tx, ty| client.pos?(tx, ty) }
      client.item_apply(self, item, 0, 8)
    end
    self.mp -= item.mp_cost
    $network.send_aoe_animation(@map_id, @x, @y, item.aoe, item.animation_id, @id, 1, item.ani_index)
  end

  def item_attack_line(item)
    tiles = line_tiles(item.line)
    $network.clients.each do |client|
      next unless client&.in_game? && client.map_id == @map_id
      next unless tiles.any? { |tx, ty| client.pos?(tx, ty) }
      client.item_apply(self, item, 0, 8)
    end
    self.mp -= item.mp_cost
    $network.send_line_animation(@map_id, @x, @y, @direction, item.line, item.animation_id, @id, 1, item.ani_index)
  end

  def item_recover(item)
    self.mp -= item.mp_cost
    item_apply(self, item, item.animation_id, item.ani_index)
  end

  def send_attack(hp_damage, mp_damage, critical, attacker_id, attacker_type, ani_index, animation_id, not_show_missed)
    $network.send_attack_enemy(@map_id, hp_damage, mp_damage, critical, attacker_id, attacker_type, ani_index, @id, animation_id)
  end

end
