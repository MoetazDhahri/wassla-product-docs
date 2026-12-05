// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.24;

/// @dev The part of ERC-20 this contract uses.
interface IERC20 {
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

/// @title CampaignEscrow
/// @notice Goal-or-refund escrow for one Wassla rewards campaign.
///
/// Backers pledge a stablecoin before the deadline. At the deadline the campaign is
/// either funded (goal met) or failed (goal missed). A failed campaign refunds every
/// backer in full. A funded campaign waits for the platform to approve delivery, then
/// pays the creator the net and the platform its fee. If delivery is not approved
/// within `deliveryWindow` after the deadline, backers can take their money back.
///
/// The rules mirror the crowdfunding package and the computeFee function of the domain package:
/// the fee is `feeBps` of the total, rounded half up to a whole cent, never below
/// `minFeeCents`, never above the total.
///
/// Nobody, including the platform, can move pledged funds anywhere except: the
/// creator and platform shares on `release`, or back to each backer on `refund`.
///
/// STATUS: draft for review and testnet use only. Not audited. Not deployed. Money
/// for real campaigns is still held by the partner bank until the team decides
/// otherwise (see `packages/contracts/README.md`).
contract CampaignEscrow {
    enum State {
        Active, // accepting pledges until the deadline
        Funded, // goal met, waiting for delivery approval
        Settled, // released to the creator and the platform
        Failed, // goal missed, or delivery never approved: backers can refund
        Cancelled // cancelled by the creator before any pledge
    }

    IERC20 public immutable token;
    address public immutable creator;
    address public immutable platform;
    /// @notice Total to reach, in token base units. A multiple of `unit`.
    uint256 public immutable goal;
    uint64 public immutable deadline;
    /// @notice Seconds after the deadline the platform has to approve delivery.
    uint64 public immutable deliveryWindow;
    uint16 public immutable feeBps;
    /// @notice Token base units in one cent. Pledges are whole cents, so the fee
    /// rounds exactly as it does off chain. A 6-decimal EUR token uses 10_000.
    uint256 public immutable unit;
    uint256 public immutable minFeeCents;

    State public state;
    uint256 public totalPledged;
    uint256 public backerCount;
    bool public deliveryApproved;
    mapping(address => uint256) public pledged;

    uint256 private _lock = 1;

    event Pledged(address indexed backer, uint256 amount, uint256 totalPledged);
    event Closed(State result, uint256 totalPledged);
    event DeliveryApproved(address indexed by);
    event Released(address indexed creator, uint256 net, address indexed platform, uint256 fee);
    event Refunded(address indexed backer, uint256 amount);
    event Cancelled();

    error InvalidParameters();
    error NotAcceptingPledges();
    error InvalidAmount();
    error CreatorCannotPledge();
    error UnexpectedTokenBehaviour();
    error DeadlineNotReached();
    error OnlyCreator();
    error OnlyPlatform();
    error NotFunded();
    error AlreadyApproved();
    error DeliveryWindowClosed();
    error NotApproved();
    error NothingToRefund();
    error RefundNotOpen();
    error HasPledges();
    error TransferFailed();
    error Reentrancy();

    constructor(
        address token_,
        address creator_,
        address platform_,
        uint256 goal_,
        uint64 deadline_,
        uint64 deliveryWindow_,
        uint16 feeBps_,
        uint256 unit_,
        uint256 minFeeCents_
    ) {
        if (
            token_.code.length == 0 ||
            creator_ == address(0) ||
            platform_ == address(0) ||
            creator_ == platform_ ||
            unit_ == 0 ||
            goal_ == 0 ||
            goal_ % unit_ != 0 ||
            deadline_ <= block.timestamp ||
            deliveryWindow_ == 0 ||
            feeBps_ > 10_000
        ) revert InvalidParameters();

        token = IERC20(token_);
        creator = creator_;
        platform = platform_;
        goal = goal_;
        deadline = deadline_;
        deliveryWindow = deliveryWindow_;
        feeBps = feeBps_;
        unit = unit_;
        minFeeCents = minFeeCents_;
    }

    modifier nonReentrant() {
        if (_lock != 1) revert Reentrancy();
        _lock = 2;
        _;
        _lock = 1;
    }

    // ------------------------------------------------------------------ views

    /// @notice The fee and the creator's net for a total, rounded like `computeFee`.
    function settlement(uint256 total) public view returns (uint256 fee, uint256 net) {
        uint256 cents = total / unit;
        uint256 feeCents = (cents * feeBps + 5_000) / 10_000; // half up
        if (feeCents < minFeeCents) feeCents = minFeeCents;
        if (feeCents > cents) feeCents = cents;
        fee = feeCents * unit;
        net = total - fee;
    }

    /// @notice Last moment the platform can approve delivery of a funded campaign.
    function deliveryDeadline() public view returns (uint256) {
        return uint256(deadline) + uint256(deliveryWindow);
    }

    // ---------------------------------------------------------------- backers

    /// @notice Pledge `amount` (whole cents) before the deadline. The caller must
    /// have approved this contract for at least `amount`.
    function pledge(uint256 amount) external nonReentrant {
        if (state != State.Active || block.timestamp >= deadline) revert NotAcceptingPledges();
        if (amount == 0 || amount % unit != 0) revert InvalidAmount();
        if (msg.sender == creator) revert CreatorCannotPledge();

        if (pledged[msg.sender] == 0) backerCount += 1;
        pledged[msg.sender] += amount;
        totalPledged += amount;

        uint256 before = token.balanceOf(address(this));
        _pull(msg.sender, amount);
        // Tokens that take a cut on transfer would make the books wrong.
        if (token.balanceOf(address(this)) - before != amount) revert UnexpectedTokenBehaviour();

        emit Pledged(msg.sender, amount, totalPledged);
    }

    /// @notice Take your pledge back when the campaign failed, or when the platform
    /// never approved delivery in time.
    function refund() external nonReentrant {
        _sync();
        if (state == State.Funded && !deliveryApproved && block.timestamp > deliveryDeadline()) {
            state = State.Failed;
            emit Closed(State.Failed, totalPledged);
        }
        if (state != State.Failed) revert RefundNotOpen();

        uint256 amount = pledged[msg.sender];
        if (amount == 0) revert NothingToRefund();
        pledged[msg.sender] = 0;
        _push(msg.sender, amount);
        emit Refunded(msg.sender, amount);
    }

    // ---------------------------------------------------------------- anyone

    /// @notice After the deadline, decide funded or failed. Safe to call again.
    function close() external {
        _sync();
        if (state == State.Active) revert DeadlineNotReached();
    }

    /// @notice Pay the creator the net and the platform its fee, once delivery is approved.
    function release() external nonReentrant {
        _sync();
        if (state != State.Funded) revert NotFunded();
        if (!deliveryApproved) revert NotApproved();

        state = State.Settled;
        (uint256 fee, uint256 net) = settlement(totalPledged);
        if (net > 0) _push(creator, net);
        if (fee > 0) _push(platform, fee);
        emit Released(creator, net, platform, fee);
    }

    // --------------------------------------------------------------- creator

    /// @notice Cancel before any pledge exists.
    function cancel() external {
        if (msg.sender != creator) revert OnlyCreator();
        if (state != State.Active || block.timestamp >= deadline) revert NotAcceptingPledges();
        if (totalPledged != 0) revert HasPledges();
        state = State.Cancelled;
        emit Cancelled();
    }

    // -------------------------------------------------------------- platform

    /// @notice The platform confirms the rewards were delivered. Moves no money by itself.
    function approveDelivery() external {
        if (msg.sender != platform) revert OnlyPlatform();
        _sync();
        if (state != State.Funded) revert NotFunded();
        if (deliveryApproved) revert AlreadyApproved();
        if (block.timestamp > deliveryDeadline()) revert DeliveryWindowClosed();
        deliveryApproved = true;
        emit DeliveryApproved(msg.sender);
    }

    // -------------------------------------------------------------- internal

    function _sync() private {
        if (state == State.Active && block.timestamp >= deadline) {
            state = totalPledged >= goal ? State.Funded : State.Failed;
            emit Closed(state, totalPledged);
        }
    }

    function _pull(address from, uint256 amount) private {
        (bool ok, bytes memory data) = address(token).call(
            abi.encodeCall(IERC20.transferFrom, (from, address(this), amount))
        );
        if (!ok || (data.length != 0 && !abi.decode(data, (bool)))) revert TransferFailed();
    }

    function _push(address to, uint256 amount) private {
        (bool ok, bytes memory data) = address(token).call(
            abi.encodeCall(IERC20.transfer, (to, amount))
        );
        if (!ok || (data.length != 0 && !abi.decode(data, (bool)))) revert TransferFailed();
    }
}
