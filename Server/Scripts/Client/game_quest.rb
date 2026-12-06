#==============================================================================
# ** Game_Quest
#------------------------------------------------------------------------------
#  Esta classe lida com a missão.
#------------------------------------------------------------------------------
#  Autor: Valentine
#==============================================================================

class Game_Quest

  attr_reader   :switch_id
  attr_reader   :variable_id
  attr_reader   :variable_amount
  attr_reader   :item_id
  attr_reader   :item_kind
  attr_accessor :item_amount
  attr_reader   :required_item_amount
  attr_reader   :enemy_id
  attr_reader   :max_kills
  attr_reader   :reward
  attr_accessor :state
  attr_accessor :kills

  def initialize(id, state, kills)
    @state = state
    @kills = kills || 0
    @switch_id = Quests::DATA[id][:switch_id] || 0
    @variable_id = Quests::DATA[id][:variable_id] || 0
    @variable_amount = Quests::DATA[id][:variable_amount] || 0
    @item_id = Quests::DATA[id][:item_id] || 0
    @item_kind = Quests::DATA[id][:item_kind] || 0
    @item_amount = 0
    @required_item_amount = Quests::DATA[id][:item_amount] || 0
    @enemy_id = Quests::DATA[id][:enemy_id] || 0
    @max_kills = Quests::DATA[id][:enemy_amount] || 0
    @reward = Reward.new
    @reward.item_id = Quests::DATA[id][:rew_item_id] || 0
    @reward.item_kind = Quests::DATA[id][:rew_item_kind] || 0
    @reward.item_amount = Quests::DATA[id][:rew_item_amount] || 0
    @reward.exp = Quests::DATA[id][:rew_exp] || 0
    @reward.gold = Quests::DATA[id][:rew_gold] || 0
    @repeat = Quests::DATA[id][:repeat] || false
  end

  def in_progress?
    @state == Enums::Quest::IN_PROGRESS
  end

  def finished?
    @state == Enums::Quest::FINISHED
  end

  def repeat?
    @repeat
  end

end